"""Novedades de las tiendas: pide sólo las fichas que no tenemos (SISTEMA-164).

Cada tienda publica en su sitemap la lista completa de sus productos. Se lee esa
lista, se compara con el "libro" de la tienda (todo lo que ya vimos, también lo
descartado) y se piden sólo las páginas nuevas. Con lo que sobra del cupo se
repasan las fichas más viejas, para tomar cambios de nombre o de foto.

Cada tienda va por su cuenta: si una falla, las demás avanzan igual, y lo que se
llegó a leer queda guardado para la próxima corrida.

Se identifica con su nombre y va despacio. Un 429 se respeta (Retry-After) y un
403 corta la tienda por ese día: nunca se intenta esquivar un bloqueo.
"""
import gzip
import io
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from farmamix_download import parse_product
from retail_download import url_ascii
from retail_metadata import producto_metadata
from retail_prepare import variants
from vtex_page import page_product

AGENTE = "CatalogoJuncos/1.0 (public catalogue reference)"
MAXIMO_RESPUESTA = 30_000_000
# Cupo por tienda y por corrida: un atraso grande se completa en varios días.
PAGINAS_POR_CORRIDA = 2500
HORAS_POR_CORRIDA = 3
REPASOS_POR_CORRIDA = 150
DIAS_PARA_REPASAR = 90
DIAS_PARA_REINTENTAR_SIN_FICHA = 30
# Recién se da por retirada una ficha que falta en la lista varios días seguidos.
DIAS_PARA_RETIRAR = 7
# Una lista mucho más corta que lo conocido no sirve para dar bajas.
LISTA_MINIMA = 0.70
FALLAS_SEGUIDAS = 10
ESPERA_MAXIMA = 900
REINTENTOS_429 = 3

# Lo que calcula la preparación: se recalcula siempre, no se guarda en el libro.
DERIVADOS = {"status", "reason", "scope_group", "subcategory", "source", "license", "verification",
             "source_date", "argentina_evidence", "gtin14", "fingerprint", "source_review_reason",
             "review_reason", "historical_reference"}


class Corte(Exception):
    """La tienda no deja seguir por hoy; lo ya leído queda guardado."""


class SinFicha(Exception):
    """La dirección está en la lista, pero ya no tiene un producto."""


def ahora():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def dias_desde(cuando, hoy=None):
    if not cuando:
        return 10_000
    return ((hoy or datetime.now(timezone.utc).date()) - date.fromisoformat(cuando[:10])).days


def espera_pedida(valor, defecto=60):
    try:
        return min(max(int(valor), 1), ESPERA_MAXIMA)
    except (TypeError, ValueError):
        return defecto


class Lector:
    """Pide de a una página por vez, con pausa, y respeta lo que pide la tienda."""

    def __init__(self, pausa, dormir=time.sleep, abrir=urllib.request.urlopen):
        self.pausa, self.dormir, self.abrir = pausa, dormir, abrir

    def leer(self, url):
        pedido = urllib.request.Request(url_ascii(url), headers={"User-Agent": AGENTE})
        for intento in range(REINTENTOS_429 + 1):
            self.dormir(self.pausa)
            try:
                with self.abrir(pedido, timeout=60) as respuesta:
                    cuerpo = respuesta.read(MAXIMO_RESPUESTA + 1)
                    final = respuesta.geturl()
                if len(cuerpo) > MAXIMO_RESPUESTA:
                    raise ValueError("Respuesta demasiado grande")
                if cuerpo[:2] == b"\x1f\x8b":
                    with gzip.GzipFile(fileobj=io.BytesIO(cuerpo)) as comprimido:
                        cuerpo = comprimido.read(MAXIMO_RESPUESTA + 1)
                    if len(cuerpo) > MAXIMO_RESPUESTA:
                        raise ValueError("Respuesta demasiado grande")
                return cuerpo, final
            except urllib.error.HTTPError as error:
                if error.code in (404, 410):
                    raise SinFicha(f"HTTP {error.code}") from error
                if error.code in (401, 403):
                    raise Corte(f"la tienda no permite el acceso (HTTP {error.code})") from error
                if error.code != 429:
                    raise
                if intento == REINTENTOS_429:
                    raise Corte("la tienda sigue pidiendo bajar el ritmo (HTTP 429)") from error
                self.dormir(espera_pedida(error.headers.get("Retry-After") if error.headers else None))


def sitemap(lector, url):
    cuerpo, _ = lector.leer(url)
    return ET.fromstring(cuerpo)


def direcciones(arbol):
    """{dirección: foto} de un sitemap. La foto sólo si la publica la tienda."""
    salida = {}
    for nodo in arbol:
        loc = nodo.find("{*}loc")
        if loc is None or not loc.text:
            continue
        foto = nodo.find("{*}image/{*}loc")
        salida[loc.text.strip()] = (foto.text or "").strip() if foto is not None else ""
    return salida


def lista(lector, indice, es_sitemap, es_producto):
    raiz = sitemap(lector, indice)
    if raiz.tag.endswith("urlset"):
        encontradas = direcciones(raiz)
    else:
        encontradas = {}
        for hijo in direcciones(raiz):
            if es_sitemap(hijo):
                encontradas.update(direcciones(sitemap(lector, hijo)))
    productos = {url: foto for url, foto in encontradas.items() if es_producto(url)}
    if not productos:
        raise ValueError("La lista de la tienda no trajo productos")
    return productos


def ruta(url):
    return urllib.parse.urlsplit(url).path


def mismo_sitio(url, host):
    return urllib.parse.urlsplit(url).hostname == host


# --- Una ficha por tienda: devuelve el producto en la forma propia de la tienda ---

def ficha_vtex(lector, url, _foto):
    origen = "https://" + urllib.parse.urlsplit(url).hostname
    slug = ruta(url).removesuffix("/p").strip("/")
    try:
        cuerpo, _ = lector.leer(origen + "/api/catalog_system/pub/products/search/"
                                + urllib.parse.quote(urllib.parse.unquote(slug), safe="") + "/p")
        exactos = [p for p in json.loads(cuerpo) if p.get("link", "").rstrip("/") == url.rstrip("/")]
        if exactos:
            return exactos
    except SinFicha:
        pass
    cuerpo, _ = lector.leer(url)
    producto = page_product(cuerpo.decode("utf-8"), url)
    if not producto:
        raise SinFicha("la página no tiene producto")
    return [producto]


def ficha_farmamix(lector, url, _foto):
    cuerpo, final = lector.leer(url)
    if not re.fullmatch(r"/productos/[^/]+/?", ruta(final)):
        raise SinFicha("redirige a una página que no es un producto")
    return parse_product(cuerpo.decode("utf-8"), final)


def ficha_farmar(lector, url, _foto):
    """La página pública trae el producto completo. Su API interna no se usa:
    responde 403 desde el 17/12/2026."""
    cuerpo, _ = lector.leer(url)
    bloque = re.search(r'<script[^>]+id="__NEXT_DATA__"[^>]*>(.*?)</script>', cuerpo.decode("utf-8"), re.S)
    if not bloque:
        raise ValueError("La página no trae los datos del producto")
    producto = (json.loads(bloque[1]).get("props", {}).get("pageProps", {}) or {}).get("product")
    if not producto or not producto.get("description"):
        raise SinFicha("la página no tiene producto")
    if str(producto["productId"]) != clave_farmar(url):
        raise ValueError("La página trae otro producto")
    return [dict(producto, url=ruta(url).rsplit("/", 1)[1])]


def ficha_farmacorp(lector, url, foto):
    """El producto de Shopify va dentro de la página pública. `products.json`
    responde 429 desde el primer pedido."""
    cuerpo, _ = lector.leer(url)
    documento = cuerpo.decode("utf-8")
    slug = urllib.parse.unquote(ruta(url).rsplit("/", 1)[1])
    decodificador = json.JSONDecoder()
    for inicio in re.finditer(r'\{"id":\d+,"title":', documento):
        try:
            producto, _ = decodificador.raw_decode(documento, inicio.start())
        except ValueError:
            continue
        if producto.get("handle") == slug and producto.get("variants"):
            unica = len(producto["variants"]) == 1
            return [{"id": producto["id"], "title": producto["title"], "handle": slug,
                     "vendor": producto.get("vendor") or "", "tags": producto.get("tags") or [],
                     "product_type": producto.get("type") or "",
                     # La foto sale del sitemap, que la da con su dirección pública.
                     "images": [{"src": foto}] if foto and unica else [],
                     "variants": [{"id": v["id"], "title": v.get("title") or "", "sku": v.get("sku"),
                                   "barcode": v.get("barcode")} for v in producto["variants"]]}]
    raise ValueError("La página no trae los datos del producto")


def clave_farmar(url):
    """El número identifica al producto; el texto que sigue cambia con el nombre."""
    return re.match(r"/producto/(\d+)", ruta(url))[1]


def tienda_vtex(host):
    return {
        "lista": lambda lector: lista(lector, f"https://{host}/sitemap.xml",
                                      lambda u: mismo_sitio(u, host) and "/sitemap/product-" in u,
                                      lambda u: mismo_sitio(u, host) and ruta(u).endswith("/p")),
        "ficha": ficha_vtex, "pausa": .5,
    }


TIENDAS = {
    "farmalife": tienda_vtex("www.farmalife.com.ar"),
    "farmaplus": tienda_vtex("www.farmaplus.com.ar"),
    "farmar": {
        "lista": lambda lector: lista(lector, "https://www.farmar.com.ar/sitemap-products.xml", lambda u: False,
                                      lambda u: mismo_sitio(u, "www.farmar.com.ar") and re.match(r"/producto/\d+", ruta(u))),
        "ficha": ficha_farmar, "pausa": 1, "clave": clave_farmar,
    },
    "farmamix": {
        "lista": lambda lector: lista(lector, "https://www.farmamix.com.ar/sitemap.xml", lambda u: False,
                                      lambda u: mismo_sitio(u, "www.farmamix.com.ar") and re.fullmatch(r"/productos/[^/]+/?", ruta(u))),
        "ficha": ficha_farmamix, "pausa": .5,
    },
    "farmacorp": {
        "lista": lambda lector: lista(lector, "https://farmacorp.com/sitemap.xml",
                                      lambda u: mismo_sitio(u, "farmacorp.com") and "/sitemap_products_" in u,
                                      lambda u: mismo_sitio(u, "farmacorp.com") and ruta(u).startswith("/products/")),
        "ficha": ficha_farmacorp, "pausa": 2,
    },
}


def clave(tienda, url):
    propia = TIENDAS[tienda].get("clave")
    return propia(url) if propia else url.rstrip("/")


def filas_de(tienda, productos, cuando):
    """Pasa el producto de la tienda a las filas planas que usa la preparación."""
    filas = []
    for producto in productos:
        datos = producto_metadata(tienda, producto, {}, {}, {})
        for fila in variants(tienda, [producto]):
            fila = {**fila, **datos.get(("public_" + tienda, str(fila["source_id"])), {}),
                    "original_brand": fila.get("brand", ""), "source_observed_at": cuando}
            filas.append(fila)
    if not filas:
        raise ValueError("El producto no trae variantes")
    return filas


def conservar_categoria(filas, anterior):
    """La página de Farmar no trae la categoría: un repaso no borra la que ya
    se conocía (sin ella la ficha podría quedar fuera del catálogo)."""
    previas = {str(f["source_id"]): f for f in (anterior or {}).get("filas", [])}
    for fila in filas:
        previa = previas.get(str(fila["source_id"]))
        if previa and previa.get("category") and not fila.get("category"):
            for campo in ("category", "category_path", "source_category_paths"):
                if campo in previa:
                    fila[campo] = previa[campo]
    return filas


# --- El libro: una línea por dirección vista ---

def leer_libro(archivo: Path):
    libro = {}
    if archivo.exists():
        with archivo.open(encoding="utf-8") as lineas:
            for linea in lineas:
                try:
                    registro = json.loads(linea)
                    libro[registro["clave"]] = registro
                except (ValueError, KeyError):
                    # Un corte puede dejar a medias sólo la última línea.
                    continue
    return libro


def guardar_libro(archivo: Path, libro):
    archivo.parent.mkdir(parents=True, exist_ok=True)
    parcial = archivo.with_suffix(".nuevo")
    with parcial.open("w", encoding="utf-8") as salida:
        for registro in libro.values():
            salida.write(json.dumps(registro, ensure_ascii=False) + "\n")
    os.replace(parcial, archivo)


def libro_desde_fichas(tienda, fichas):
    """Arma el libro con lo que ya está en la base (también lo descartado)."""
    libro = {}
    for ficha in fichas:
        url = ficha.get("source_ref") or ""
        try:
            llave = clave(tienda, url)
        except TypeError:
            continue
        fila = {k: v for k, v in ficha.items() if k not in DERIVADOS}
        fila["image_label"] = ""
        fila["source_observed_at"] = ficha.get("source_date") or ""
        registro = libro.setdefault(llave, {"clave": llave, "url": url, "visto": fila["source_observed_at"], "filas": []})
        if all(otra["source_id"] != fila["source_id"] for otra in registro["filas"]):
            registro["filas"].append(fila)
    return libro


def sembrar(tienda):
    """Lo ya conocido, desde la base del catálogo (sólo lectura)."""
    import psycopg
    from install import DB, credentials
    with psycopg.connect(**credentials(), dbname=DB, options="-c default_transaction_read_only=on") as conexion:
        if not conexion.execute("SELECT to_regclass('reference_catalog.source_record')").fetchone()[0]:
            return {}
        fichas = conexion.execute(
            "SELECT DISTINCT ON (source_id) payload FROM reference_catalog.source_record WHERE source=%s "
            "ORDER BY source_id, observed_at DESC", ("public_" + tienda,)).fetchall()
    return libro_desde_fichas(tienda, [fila[0] for fila in fichas])


def pendientes(libro, publicadas, hoy=None):
    """Primero lo que no tenemos; después, un repaso acotado de lo más viejo."""
    nuevas, repasos = [], []
    for llave, (url, foto) in publicadas.items():
        registro = libro.get(llave)
        if registro is None:
            nuevas.append((llave, url, foto))
            continue
        edad = dias_desde(registro.get("visto"), hoy)
        if edad >= (DIAS_PARA_REINTENTAR_SIN_FICHA if registro.get("sin_ficha") else DIAS_PARA_REPASAR):
            repasos.append((edad, llave, url, foto))
    repasos.sort(key=lambda r: -r[0])
    return nuevas, [r[1:] for r in repasos[:REPASOS_POR_CORRIDA]]


def marcar_ausentes(libro, publicadas, hoy):
    """Marca lo que salió de la lista. Si la lista vino muy corta, no da bajas."""
    vigentes = [r for r in libro.values() if not r.get("ausente_desde")]
    presentes = sum(r["clave"] in publicadas for r in vigentes)
    if vigentes and presentes < len(vigentes) * LISTA_MINIMA:
        return False
    for registro in libro.values():
        if registro["clave"] in publicadas:
            registro.pop("ausente_desde", None)
        else:
            registro.setdefault("ausente_desde", hoy.isoformat())
    return True


def contenido(registro):
    filas = [{k: v for k, v in f.items() if k != "source_observed_at"} for f in (registro or {}).get("filas", [])]
    return json.dumps(sorted(filas, key=lambda f: str(f.get("source_id"))), sort_keys=True, ensure_ascii=False)


def recolectar(tienda, archivo: Path, sembrador=sembrar, lector=None, maximo=PAGINAS_POR_CORRIDA,
               reloj=time.monotonic, avisar=print):
    """Una pasada por la tienda. Nunca levanta: informa qué pasó y guarda lo leído."""
    definicion = TIENDAS[tienda]
    lector = lector or Lector(definicion["pausa"])
    resumen = {"lista_leida": False, "publicadas": None, "nuevas": 0, "repasadas": 0, "cambiadas": 0,
               "sin_ficha": 0, "fallas": 0, "faltan": None, "motivo": None}
    inicio = reloj()
    hoy = datetime.now(timezone.utc).date()
    libro = {}
    cargado = False
    try:
        libro = leer_libro(archivo)
        if not libro:
            libro = sembrador(tienda)
            avisar(f"{tienda}: {len(libro)} fichas conocidas tomadas de la base.")
        cargado = True
        guardar_libro(archivo, libro)
        publicadas = {clave(tienda, url): (url, foto) for url, foto in definicion["lista"](lector).items()}
        resumen.update(lista_leida=True, publicadas=len(publicadas))
        if not marcar_ausentes(libro, publicadas, hoy):
            resumen["motivo"] = "la lista vino mucho más corta que lo conocido: no se dieron bajas"
        nuevas, repasos = pendientes(libro, publicadas, hoy)
        avisar(f"{tienda}: {len(publicadas)} publicadas, {len(nuevas)} que no tenemos.")
        resumen["faltan"] = len(nuevas)
        seguidas = 0
        with archivo.open("a", encoding="utf-8") as diario:
            for indice, (llave, url, foto) in enumerate((nuevas + repasos)[:maximo]):
                if reloj() - inicio > HORAS_POR_CORRIDA * 3600:
                    resumen["motivo"] = "se terminó el tiempo de esta corrida; sigue en la próxima"
                    break
                es_nueva = indice < len(nuevas)
                cuando = ahora()
                try:
                    filas = filas_de(tienda, definicion["ficha"](lector, url, foto), cuando)
                    registro = {"clave": llave, "url": url, "visto": cuando,
                                "filas": conservar_categoria(filas, libro.get(llave))}
                    if contenido(registro) != contenido(libro.get(llave)):
                        resumen["cambiadas"] += 1
                    seguidas = 0
                except SinFicha as motivo:
                    # Se conserva lo que ya se sabía; sólo se anota para no insistir.
                    registro = {**libro.get(llave, {"clave": llave, "url": url, "filas": []}),
                                "visto": cuando, "sin_ficha": str(motivo)}
                    resumen["sin_ficha"] += 1
                    seguidas = 0
                except Corte:
                    raise
                except Exception as error:  # noqa: BLE001 - una página rota no frena la tienda
                    resumen["fallas"] += 1
                    seguidas += 1
                    avisar(f"{tienda}: {url}: {type(error).__name__}: {error}")
                    if seguidas >= FALLAS_SEGUIDAS:
                        raise Corte(f"{FALLAS_SEGUIDAS} páginas seguidas con error ({type(error).__name__})") from error
                    continue
                libro[llave] = registro
                diario.write(json.dumps(registro, ensure_ascii=False) + "\n")
                diario.flush()
                if es_nueva:
                    resumen["nuevas"] += 1
                    resumen["faltan"] -= 1
                else:
                    resumen["repasadas"] += 1
                if (indice + 1) % 100 == 0:
                    avisar(f"{tienda}: {indice + 1} páginas leídas.")
    except Exception as error:  # noqa: BLE001 - cada tienda por su cuenta
        resumen["motivo"] = str(error) if isinstance(error, Corte) else f"{type(error).__name__}: {error}"
    if cargado:
        guardar_libro(archivo, libro)
    resumen["fichas"] = len(libro)
    if resumen["motivo"]:
        avisar(f"{tienda}: {resumen['motivo']}.")
    return resumen


def captura(tienda, archivo: Path, destino: Path, hoy=None):
    """Escribe la tienda como captura para retail_prepare. Devuelve cuántas filas."""
    hoy = hoy or datetime.now(timezone.utc).date()
    filas = {}
    for registro in sorted(leer_libro(archivo).values(), key=lambda r: r.get("visto") or ""):
        ausente = registro.get("ausente_desde")
        # Retirada: deja de ser vigente y la preparación la conserva como histórica.
        if ausente and date.fromisoformat(ausente) <= hoy - timedelta(days=DIAS_PARA_RETIRAR):
            continue
        for fila in registro["filas"]:
            # Si un producto cambió de dirección, queda la ficha más reciente.
            filas[str(fila["source_id"])] = fila
    if not filas:
        return 0
    destino = destino / tienda
    destino.mkdir(parents=True, exist_ok=True)
    (destino / "catalogue.json").write_text(json.dumps(list(filas.values()), ensure_ascii=False), encoding="utf-8")
    (destino / "coverage.json").write_text(json.dumps({"formato": "libro", "products": len(filas)}), encoding="utf-8")
    return len(filas)
