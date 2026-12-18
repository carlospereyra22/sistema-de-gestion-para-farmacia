import io
import json
import tempfile
import unittest
import urllib.error
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

import install
import novedades as n
from retail_prepare import prepare
from coverage_audit import audit

URLS = "http://www.sitemaps.org/schemas/sitemap/0.9"


def mapa(*urls):
    return f'<urlset xmlns="{URLS}">' + "".join(f"<url><loc>{u}</loc></url>" for u in urls) + "</urlset>"


def farmar_url(numero, texto="producto"):
    return f"https://www.farmar.com.ar/producto/{numero}-{texto}"


def farmar_pagina(numero, codigo, nombre, imagen=None):
    datos = {"props": {"pageProps": {"product": {"productId": numero, "description": nombre, "barcode": codigo,
                                                  "brandDescription": "DOVE", "imageUrl": imagen, "url": "otro"}}}}
    return f'<script id="__NEXT_DATA__" type="application/json">{json.dumps(datos)}</script>'


class Respuesta(io.BytesIO):
    def __init__(self, texto, url):
        super().__init__(texto.encode("utf-8"))
        self.url = url

    def geturl(self):
        return self.url


class Tienda:
    """Internet de mentira: {dirección: texto, código HTTP o lista de respuestas}."""

    def __init__(self, paginas):
        self.paginas, self.pedidos, self.esperas = paginas, [], []
        self.lector = n.Lector(1, dormir=self.esperas.append, abrir=self.abrir)

    def abrir(self, pedido, timeout):
        url = pedido.full_url
        self.pedidos.append(url)
        self.agente = pedido.get_header("User-agent")
        valor = self.paginas.get(url, 404)
        if isinstance(valor, list):
            valor = valor.pop(0) if len(valor) > 1 else valor[0]
        if isinstance(valor, int):
            raise urllib.error.HTTPError(url, valor, "x", {"Retry-After": "60"}, None)
        return Respuesta(valor, url)


LISTA = "https://www.farmar.com.ar/sitemap-products.xml"
CODIGOS = {1: "7791293050331", 2: "7791274196447", 3: "7791293045962"}


def farmar(numeros, **extra):
    paginas = {LISTA: mapa(*[farmar_url(i) for i in numeros])}
    paginas.update({farmar_url(i): farmar_pagina(i, CODIGOS[i], f"Shampoo Dove {i} x 400 ml") for i in numeros})
    paginas.update(extra.get("paginas", {}))
    return Tienda(paginas)


class NovedadesTest(unittest.TestCase):
    def setUp(self):
        carpeta = tempfile.TemporaryDirectory()
        self.addCleanup(carpeta.cleanup)
        self.raiz = Path(carpeta.name)
        self.libro = self.raiz / "libros" / "farmar.jsonl"

    def pasar(self, tienda, sembrador=lambda t: {}, **extra):
        return n.recolectar("farmar", self.libro, sembrador, tienda.lector, avisar=lambda _: None, **extra)

    def conocida(self, numero, visto, **extra):
        return {"source_ref": farmar_url(numero), "source_id": str(numero), "code": CODIGOS[numero],
                "name": f"Shampoo Dove {numero} x 400 ml", "brand": "DOVE", "category": "Cabello", "category_path": ["Cabello"],
                "source_category_paths": [["Cabello"]], "source_tags": [], "image_url": "", "presentation": "400 ml",
                "status": "candidate", "source": "public_farmar", "source_date": visto, **extra}

    def test_pide_solo_lo_que_no_tenemos(self):
        hoy = date.today().isoformat()
        sembrador = lambda t: n.libro_desde_fichas(t, [self.conocida(1, hoy), self.conocida(2, hoy, status="discard")])
        tienda = farmar([1, 2, 3])
        resumen = self.pasar(tienda, sembrador)
        self.assertEqual(tienda.pedidos, [LISTA, farmar_url(3)])
        self.assertEqual((resumen["nuevas"], resumen["faltan"], resumen["fichas"]), (1, 0, 3))
        self.assertEqual(tienda.agente, n.AGENTE)
        # La segunda pasada sólo mira la lista.
        tienda = farmar([1, 2, 3])
        self.assertEqual(self.pasar(tienda)["cambiadas"], 0)
        self.assertEqual(tienda.pedidos, [LISTA])

    def test_un_cambio_de_nombre_en_la_direccion_no_es_un_producto_nuevo(self):
        hoy = date.today().isoformat()
        tienda = Tienda({LISTA: mapa(farmar_url(1, "con-otro-nombre"))})
        self.pasar(tienda, lambda t: n.libro_desde_fichas(t, [self.conocida(1, hoy)]))
        self.assertEqual(tienda.pedidos, [LISTA])

    def test_un_403_corta_la_tienda_sin_insistir_y_guarda_lo_leido(self):
        tienda = farmar([1, 2, 3], paginas={farmar_url(2): 403})
        resumen = self.pasar(tienda)
        self.assertEqual(tienda.pedidos, [LISTA, farmar_url(1), farmar_url(2)])
        self.assertEqual((resumen["nuevas"], resumen["faltan"]), (1, 2))
        self.assertIn("403", resumen["motivo"])
        self.assertEqual(list(n.leer_libro(self.libro)), ["1"])
        # Al otro día sigue donde quedó.
        tienda = farmar([1, 2, 3])
        self.assertEqual(self.pasar(tienda)["faltan"], 0)
        self.assertNotIn(farmar_url(1), tienda.pedidos)

    def test_respeta_lo_que_pide_la_tienda_ante_un_429(self):
        tienda = farmar([1], paginas={farmar_url(1): [429, farmar_pagina(1, CODIGOS[1], "Shampoo Dove x 400 ml")]})
        self.assertEqual(self.pasar(tienda)["nuevas"], 1)
        self.assertIn(60, tienda.esperas)
        tienda = farmar([2], paginas={farmar_url(2): 429})
        self.assertIn("429", self.pasar(tienda)["motivo"])
        self.assertEqual(tienda.pedidos.count(farmar_url(2)), n.REINTENTOS_429 + 1)

    def test_una_pagina_rota_no_frena_y_muchas_seguidas_si(self):
        resumen = self.pasar(farmar([1, 2, 3], paginas={farmar_url(2): "<html>sin datos</html>"}))
        self.assertEqual((resumen["nuevas"], resumen["fallas"], resumen["faltan"]), (2, 1, 1))
        numeros = range(100, 150)
        tienda = Tienda({LISTA: mapa(*map(farmar_url, numeros)), **{farmar_url(i): 500 for i in numeros}})
        self.pasar(tienda)
        self.assertEqual(len(tienda.pedidos), 1 + n.FALLAS_SEGUIDAS)

    def test_respeta_el_cupo_de_la_corrida(self):
        resumen = self.pasar(farmar([1, 2, 3]), maximo=2)
        self.assertEqual((resumen["nuevas"], resumen["faltan"]), (2, 1))

    def test_una_direccion_sin_producto_no_se_vuelve_a_pedir_enseguida(self):
        tienda = farmar([1], paginas={farmar_url(1): 404})
        self.assertEqual(self.pasar(tienda)["sin_ficha"], 1)
        tienda = farmar([1])
        self.pasar(tienda)
        self.assertEqual(tienda.pedidos, [LISTA])
        hoy = datetime.now(timezone.utc).date() + timedelta(days=n.DIAS_PARA_REINTENTAR_SIN_FICHA)
        _, repasos = n.pendientes(n.leer_libro(self.libro), {"1": (farmar_url(1), "")}, hoy)
        self.assertEqual(len(repasos), 1)

    def test_el_repaso_no_pierde_la_categoria_que_la_pagina_no_trae(self):
        vieja = (date.today() - timedelta(days=n.DIAS_PARA_REPASAR + 1)).isoformat()
        sembrador = lambda t: n.libro_desde_fichas(t, [self.conocida(1, vieja)])
        pagina = farmar_pagina(1, CODIGOS[1], "Shampoo Dove Nuevo x 400 ml")
        resumen = self.pasar(farmar([1], paginas={farmar_url(1): pagina}), sembrador)
        self.assertEqual((resumen["repasadas"], resumen["cambiadas"]), (1, 1))
        fila = n.leer_libro(self.libro)["1"]["filas"][0]
        self.assertEqual((fila["name"], fila["category"], fila["category_path"]),
                         ("Shampoo Dove Nuevo x 400 ml", "Cabello", ["Cabello"]))

    def test_una_lista_muy_corta_no_da_bajas(self):
        libro = {str(i): {"clave": str(i)} for i in range(10)}
        self.assertFalse(n.marcar_ausentes(libro, {"1": 0, "2": 0}, date(2026, 12, 18)))
        self.assertFalse(any("ausente_desde" in r for r in libro.values()))
        self.assertTrue(n.marcar_ausentes(libro, {str(i): 0 for i in range(9)}, date(2026, 12, 18)))
        self.assertEqual(libro["9"]["ausente_desde"], "2026-12-18")
        n.marcar_ausentes(libro, {str(i): 0 for i in range(10)}, date(2026, 12, 19))
        self.assertNotIn("ausente_desde", libro["9"])

    def test_la_ficha_sale_de_la_captura_recien_a_los_dias_de_faltar(self):
        libro = n.libro_desde_fichas("farmar", [self.conocida(1, "2026-12-01"), self.conocida(2, "2026-12-01")])
        libro["2"]["ausente_desde"] = "2026-12-10"
        n.guardar_libro(self.libro, libro)
        self.assertEqual(n.captura("farmar", self.libro, self.raiz / "a", date(2026, 12, 12)), 2)
        self.assertEqual(n.captura("farmar", self.libro, self.raiz / "b", date(2026, 12, 18)), 1)
        self.assertEqual(n.captura("farmar", self.raiz / "nada.jsonl", self.raiz / "c"), 0)

    def test_un_libro_cortado_a_medias_se_lee_igual(self):
        self.pasar(farmar([1]))
        with self.libro.open("a", encoding="utf-8") as archivo:
            archivo.write('{"clave": "2", "fil')
        self.assertEqual(list(n.leer_libro(self.libro)), ["1"])

    def test_si_no_se_puede_leer_la_base_no_pisa_nada_ni_baja_todo(self):
        tienda = farmar([1])
        def falla(_):
            raise RuntimeError("base apagada")
        self.assertIn("base apagada", self.pasar(tienda, falla)["motivo"])
        self.assertEqual(tienda.pedidos, [])
        self.assertFalse(self.libro.exists())

    def test_farmacorp_lee_el_producto_de_la_pagina_y_la_foto_del_sitemap(self):
        producto = {"id": 5, "title": "Jabón", "handle": "7791293050331", "vendor": "DOVE", "type": "",
                    "tags": ["Supermercado"], "variants": [{"id": 9, "title": "Default Title", "sku": "1", "barcode": "7791293050331"}]}
        url = "https://farmacorp.com/products/7791293050331"
        ajeno = json.dumps({"id": 1, "title": "Relacionado", "handle": "otro", "variants": [{"id": 2}]}, separators=(",", ":"))
        tienda = Tienda({url: f"<script>{ajeno}</script><script>x={json.dumps(producto, separators=(',', ':'))}</script>"})
        filas = n.filas_de("farmacorp", n.ficha_farmacorp(tienda.lector, url, "https://cdn.shopify.com/a.jpg"), "2026-12-18")
        self.assertEqual(len(filas), 1)
        self.assertEqual((filas[0]["code"], filas[0]["name"], filas[0]["image_url"], filas[0]["source_tags"]),
                         ("7791293050331", "Jabón", "https://cdn.shopify.com/a.jpg", ["Supermercado"]))

    def test_no_sale_del_sitio_de_la_tienda(self):
        ajena = "https://otro-sitio.com/producto/9-x"
        tienda = Tienda({LISTA: mapa(farmar_url(1), ajena), farmar_url(1): farmar_pagina(1, CODIGOS[1], "Shampoo x 1 ml")})
        self.assertEqual(self.pasar(tienda)["publicadas"], 1)
        self.assertNotIn(ajena, tienda.pedidos)

    def test_los_libros_pasan_por_la_preparacion_y_la_auditoria(self):
        hoy = date.today().isoformat()
        self.pasar(farmar([1, 2]), lambda t: n.libro_desde_fichas(t, [self.conocida(1, hoy)]))
        retail, preparado, base = self.raiz / "retail", self.raiz / "preparado", self.raiz / "base.jsonl"
        base.write_text("", encoding="utf-8")
        n.captura("farmar", self.libro, retail)
        # Un código de una tienda que no se pudo leer sigue en el catálogo.
        previa = self.raiz / "previa.jsonl"
        previa.write_text(json.dumps({**self.conocida(3, hoy), "source": "public_farmacorp", "gtin14": CODIGOS[3].zfill(14),
                                      "fingerprint": "f", "license": "x", "argentina_evidence": "x",
                                      "verification": "x", "scope_group": "Cabello", "subcategory": ""}) + "\n", encoding="utf-8")
        with mock.patch("builtins.print"):
            prepare(retail, base, preparado, ["farmar"], previa, True)
            audit(retail, preparado)
        codigos = {json.loads(l)["code"] for l in (preparado / "candidates.jsonl").read_text(encoding="utf-8").splitlines()}
        self.assertEqual(codigos, set(CODIGOS.values()))


class ConexionTest(unittest.TestCase):
    def test_en_el_servidor_todos_los_pasos_usan_su_conexion(self):
        # La verificación posterior buscaba apps/api/.env, que en el servidor no existe.
        direccion = "postgresql://u:c@127.0.0.1:5432/" + install.DB
        with mock.patch.dict("os.environ", {"CATALOGO_DATABASE_URL": direccion}):
            self.assertEqual(install.credentials()["user"], "u")
        fuente = (Path(install.__file__).parent / "catalog_readiness.py").read_text(encoding="utf-8")
        self.assertNotIn("local_credentials", fuente)

    def test_el_respaldo_no_pide_los_aportes_de_las_farmacias(self):
        # El rol de la carga no puede leer aporte_farmacia: el 18/12/2026 frenó la instalación.
        self.assertEqual(install.SCHEMAS, ("reference_catalog", "beauty_odbl"))
        fuente = Path(install.__file__).read_text(encoding="utf-8")
        self.assertIn('*[f"--schema={schema}" for schema in SCHEMAS]', fuente)


if __name__ == "__main__":
    unittest.main()
