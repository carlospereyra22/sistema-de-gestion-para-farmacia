"""Actualización del catálogo externo (SISTEMA-113; por novedades desde SISTEMA-164).

Corre todos los días. De cada tienda lee la lista de productos y pide sólo los
que no tenemos (novedades.py). Una vez por semana, o antes si se juntaron muchas
novedades, prepara, baja fotos, audita e instala SÓLO si los controles dan bien;
si no, no toca la base y deja el motivo en el resumen.

Una tienda que falla no frena a las demás. Sólo suma: las fichas que una tienda
ya no publica quedan como históricas. Nunca toca la base comercial ni los aportes
de las farmacias (esquema aporte_farmacia).

Uso (desde la raíz del repo o desde el servidor):
  uv run --python 3.12 --with httpx --with pillow --with openpyxl \
    --with "psycopg[binary]" python scripts/external-catalog/actualizar_mensual.py \
    --datos data/external-catalog [--instalar-ya | --sin-instalar] [--tienda farmar]

En el servidor, CATALOGO_DATABASE_URL y CATALOGO_RESPALDOS indican la base y la
carpeta de respaldos (ver install.py). Lo leído queda en datos/libros/: una
corrida cortada sigue donde quedó.
"""
import argparse
import hashlib
import json
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

import novedades

AQUI = Path(__file__).resolve().parent
TIENDAS = list(novedades.TIENDAS)
# Se junta todos los días y se instala una vez por semana (cada instalación
# respalda la base entera), o antes si hay muchas novedades.
DIAS_ENTRE_INSTALACIONES = 7
NOVEDADES_PARA_ADELANTAR = 300
# Una tienda que no se puede leer hace más que esto hace fallar el servicio: se
# ve en `systemctl --failed`.
DIAS_SIN_LEER = 10
# Instalar con muchas fotos menos que las de hoy indica un problema.
FOTOS_MINIMAS = 0.98
BAJAS_MAXIMAS = 0.01
BAJAS_MAXIMAS_MINIMO = 50
RESUMENES_CONSERVADOS = 60


class Detener(Exception):
    """Un control no pasó: no se instala y se informa el motivo."""


def ahora():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def registrar(texto):
    print(f"[{datetime.now().strftime('%H:%M:%S')}] {texto}", flush=True)


def correr(argumentos, registro: Path):
    """Corre un paso con el mismo Python; la salida va a su registro."""
    registro.parent.mkdir(parents=True, exist_ok=True)
    with registro.open("a", encoding="utf-8") as salida:
        salida.write(f"\n== {ahora()} {' '.join(map(str, argumentos))}\n")
        salida.flush()
        resultado = subprocess.run([sys.executable, *map(str, argumentos)],
                                   cwd=AQUI, stdout=salida, stderr=subprocess.STDOUT)
    return resultado.returncode


def gtins(candidatos: Path):
    if not candidatos.exists():
        return set()
    with candidatos.open(encoding="utf-8") as archivo:
        return {json.loads(linea)["gtin14"] for linea in archivo if linea.strip()}


# Lo único de una preparación que usa la siguiente.
SE_CONSERVA = ("candidates.jsonl", "code-images.jsonl", "report.json", "manifest.json",
               "postgres-result.json", "readiness.json", "coverage-audit.json")


def promover(preparado: Path, destino: Path):
    """Deja en destino sólo lo que hace falta para la próxima corrida."""
    nuevo = destino.with_name(destino.name + ".nuevo")
    if nuevo.exists():
        shutil.rmtree(nuevo)
    nuevo.mkdir(parents=True)
    for nombre in SE_CONSERVA:
        if (preparado / nombre).exists():
            shutil.copyfile(preparado / nombre, nuevo / nombre)
    if destino.exists():
        shutil.rmtree(destino)
    nuevo.rename(destino)


def limpiar_intentos_viejos(staging: Path, fecha: str):
    """Borra las carpetas de trabajo de corridas de otras fechas (una corrida
    cortada se retoma con su misma fecha). Así nunca se apilan descargas."""
    vigentes = {f"refresh-{fecha}", f"refresh-{fecha}-prepared"}
    borradas = []
    for carpeta in sorted(staging.glob("refresh-*")) if staging.exists() else []:
        if carpeta.is_dir() and carpeta.name not in vigentes:
            shutil.rmtree(carpeta)
            borradas.append(carpeta.name)
    return borradas


def fotos_por_codigo(datos: Path, preparado: Path, registros: Path):
    """Fotos por código de tiendas que no se capturan (SISTEMA-163). Nunca frena
    la actualización: si el paso falla, quedan las del mes anterior."""
    anterior = datos / "current" / "code-images.jsonl"
    argumentos = [AQUI / "fotos_por_codigo.py", preparado, "--cache", datos / "images"]
    if anterior.exists():
        argumentos += ["--anterior", anterior]
    if correr(argumentos, registros / "fotos-por-codigo.log") == 0:
        try:
            return json.loads((preparado / "code-image-report.json").read_text(encoding="utf-8"))["con_foto"]
        except (FileNotFoundError, KeyError, ValueError):
            return None
    registrar("Las fotos por código fallaron; se usan las del mes anterior.")
    destino = preparado / "code-images.jsonl"
    if anterior.exists():
        shutil.copyfile(anterior, destino)
    elif destino.exists():
        destino.unlink()
    return "fallo"


def limpiar_resumenes(carpeta: Path, conservar=RESUMENES_CONSERVADOS):
    """Conserva sólo los últimos resúmenes (uno por corrida)."""
    resumenes = sorted(carpeta.glob("*.json"))
    for viejo in resumenes[:-conservar] if len(resumenes) > conservar else []:
        viejo.unlink()


def leer_json(archivo: Path, defecto):
    try:
        return json.loads(archivo.read_text(encoding="utf-8"))
    except (FileNotFoundError, ValueError):
        return defecto


def limpiar_lo_instalado(datos: Path):
    """Todo lo instalado ya está en la base: no se guarda otra vez en el disco.
    La caché de fotos se vuelve a armar desde la base cuando haga falta."""
    for carpeta in (datos / "images", datos / "staging", datos / "sources"):
        if carpeta.exists():
            shutil.rmtree(carpeta)


def contar_fotos(carpeta: Path):
    """Códigos con foto de una preparación (propia o por código)."""
    codigos = set()
    for nombre in ("images.jsonl", "code-images.jsonl"):
        codigos |= gtins(carpeta / nombre)
    return len(codigos)


def sembrar_fotos(cache: Path):
    """Pasa a la caché las fotos que ya están instaladas, para no bajarlas de
    nuevo ni perderlas si la tienda las sacó. Devuelve (instaladas, copiadas)."""
    import psycopg
    from install import DB, credentials
    cache.mkdir(parents=True, exist_ok=True)
    fichas = ("SELECT payload->'image'->>'url', payload->'image'->>'sha256', payload->'image'->>'data_url' "
              "FROM reference_catalog.product WHERE eligible AND payload ? 'image'")
    medicamentos = ("SELECT url, sha256, 'data:image/jpeg;base64,' || translate(encode(foto, 'base64'), E'\\n', '') "
                    "FROM reference_catalog.medicine_image")
    instaladas = copiadas = 0

    def guardar(url, sha256, data_url):
        destino = cache / (hashlib.sha256(url.encode()).hexdigest() + ".json")
        if destino.exists():
            return 0
        destino.write_text(json.dumps({"data_url": data_url, "sha256": sha256, "url": url}), encoding="utf-8")
        return 1

    with psycopg.connect(**credentials(), dbname=DB, options="-c default_transaction_read_only=on") as conexion:
        with conexion.cursor(name="fotos_instaladas") as cursor:
            cursor.itersize = 200
            cursor.execute(fichas)
            for fila in cursor:
                instaladas += 1
                copiadas += guardar(*fila)
        # La crea la primera instalación con fotos de medicamentos (SISTEMA-122).
        if conexion.execute("SELECT to_regclass('reference_catalog.medicine_image')").fetchone()[0]:
            with conexion.cursor(name="fotos_medicamentos") as cursor:
                cursor.itersize = 200
                cursor.execute(medicamentos)
                for fila in cursor:
                    copiadas += guardar(*fila)
    return instaladas, copiadas


def anotar_estado(estado, resultados, cuando):
    """Guarda cuándo se pudo leer cada tienda y cuántas novedades hay sin instalar."""
    for tienda, resultado in resultados.items():
        ficha = estado.setdefault("tiendas", {}).setdefault(tienda, {"desde": cuando})
        ficha["ultimo_intento"] = cuando
        ficha["motivo"] = resultado["motivo"]
        if resultado["lista_leida"]:
            ficha["ultima_lectura"] = cuando
        ficha["faltan"] = resultado["faltan"] if resultado["faltan"] is not None else ficha.get("faltan")
    estado["sin_instalar"] = estado.get("sin_instalar", 0) + sum(r["cambiadas"] for r in resultados.values())
    return estado


def tiendas_sin_leer(estado):
    """Avisos de las tiendas que hace demasiado que no se pueden leer."""
    avisos = []
    for tienda, ficha in sorted(estado.get("tiendas", {}).items()):
        dias = novedades.dias_desde(ficha.get("ultima_lectura") or ficha.get("desde"))
        if dias > DIAS_SIN_LEER:
            avisos.append(f"{tienda}: hace {dias} días que no se puede leer ({ficha.get('motivo')}).")
    return avisos


def toca_instalar(estado):
    """Por qué corresponde instalar hoy, o None."""
    if not estado.get("instalado"):
        return "primera instalación por novedades"
    if not estado.get("sin_instalar"):
        return None
    if estado["sin_instalar"] >= NOVEDADES_PARA_ADELANTAR:
        return f"{estado['sin_instalar']} novedades juntas"
    if novedades.dias_desde(estado["instalado"]) >= DIAS_ENTRE_INSTALACIONES:
        return "pasó una semana"
    return None


def instalar(datos: Path, fecha: str, resumen, sin_instalar):
    """Prepara, controla e instala lo que hay en los libros."""
    refresco = datos / "staging" / f"refresh-{fecha}"
    preparado = datos / "staging" / f"refresh-{fecha}-prepared"
    registros = refresco / "logs"
    # Se arma siempre desde los libros: lo que quedó de otro intento no sirve.
    for carpeta in (refresco, preparado):
        if carpeta.exists():
            shutil.rmtree(carpeta)
    resumen["fichas"] = {t: novedades.captura(t, datos / "libros" / f"{t}.jsonl", refresco) for t in TIENDAS}
    con_fichas = [t for t in TIENDAS if resumen["fichas"][t]]
    if not con_fichas:
        raise Detener("No hay fichas de ninguna tienda.")

    registrar("Preparando las fichas...")
    anteriores = gtins(datos / "current" / "candidates.jsonl")
    preparar = [AQUI / "retail_prepare.py", "--retail", refresco,
                "--baseline", datos / "baseline" / "candidates.jsonl",
                "--output", preparado, "--full-retail-catalog", "--sources", *con_fichas]
    if anteriores:
        preparar += ["--previous", datos / "current" / "candidates.jsonl"]
    if correr(preparar, registros / "preparar.log"):
        raise Detener("Falló la preparación.")
    nuevos = gtins(preparado / "candidates.jsonl")
    faltan = anteriores - nuevos
    resumen["codigos"] = {"antes": len(anteriores), "ahora": len(nuevos),
                          "nuevos": len(nuevos - anteriores), "faltan": len(faltan)}
    resumen["codigos"]["ejemplos_que_faltan"] = sorted(faltan)[:50]
    # Sólo sumar: los que una tienda dejó de publicar siguen como históricos.
    # Pueden salir pocos con razón (una tienda lo pasó a medicamento); muchos
    # indican un problema y no se instala.
    if len(faltan) > max(BAJAS_MAXIMAS_MINIMO, len(anteriores) * BAJAS_MAXIMAS):
        raise Detener(f"Faltarían {len(faltan)} códigos que hoy están vigentes.")

    instaladas, copiadas = sembrar_fotos(datos / "images")
    registrar(f"Bajando fotos nuevas ({instaladas} ya instaladas, {copiadas} copiadas a la caché)...")
    if correr([AQUI / "retail_images.py", preparado, "--cache", datos / "images"], registros / "fotos.log"):
        raise Detener("Falló la descarga de fotos.")
    # Fotos de medicamentos (SISTEMA-122): una foto que no baja no frena nada.
    registrar("Bajando fotos de medicamentos...")
    if correr([AQUI / "medicine_images.py", preparado, "--cache", datos / "images"],
              registros / "fotos-medicamentos.log"):
        raise Detener("Falló la descarga de fotos de medicamentos.")
    registrar("Buscando fotos por código para las fichas sin foto...")
    resumen["fotos_por_codigo"] = fotos_por_codigo(datos, preparado, registros)
    resumen["fotos"] = {"antes": instaladas, "ahora": contar_fotos(preparado)}
    if resumen["fotos"]["ahora"] < instaladas * FOTOS_MINIMAS:
        raise Detener(f"Quedarían {resumen['fotos']['ahora']} fotos y hoy hay {instaladas}.")
    registrar("Auditando la cobertura...")
    if correr([AQUI / "coverage_audit.py", refresco, preparado], registros / "auditoria.log"):
        raise Detener("La auditoría de cobertura no cerró.")
    if sin_instalar:
        registrar("Preparado y auditado; no se instala (--sin-instalar).")
        return False
    registrar("Instalando (con respaldo previo)...")
    if correr([AQUI / "install.py", preparado, "--manifest", preparado / "manifest.json"],
              registros / "instalar.log"):
        raise Detener("Falló la instalación; la base quedó como estaba.")
    if correr([AQUI / "catalog_readiness.py", preparado], registros / "verificar.log"):
        raise Detener("Se instaló, pero la verificación posterior falló: revisar.")
    promover(preparado, datos / "current")
    limpiar_lo_instalado(datos)
    registrar(f"Listo: {resumen['codigos']['nuevos']} códigos nuevos.")
    return True


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--datos", type=Path, required=True)
    parser.add_argument("--fecha", default=datetime.now().strftime("%Y%m%d"))
    parser.add_argument("--sin-instalar", action="store_true",
                        help="Prepara y audita ahora, pero no toca la base")
    parser.add_argument("--instalar-ya", action="store_true",
                        help="Instala ahora, sin esperar la semana")
    parser.add_argument("--tienda", action="append", choices=TIENDAS,
                        help="Lee sólo esa tienda (se puede repetir)")
    parser.add_argument("--maximo", type=int, default=novedades.PAGINAS_POR_CORRIDA,
                        help="Páginas por tienda en esta corrida")
    a = parser.parse_args()
    datos = a.datos.resolve()
    archivo_estado = datos / "estado.json"
    estado = leer_json(archivo_estado, {})
    resumen = {"fecha": a.fecha, "inicio": ahora(), "instalado": False}
    destino_resumen = datos / "resumenes" / f"{a.fecha}.json"
    destino_resumen.parent.mkdir(parents=True, exist_ok=True)
    falla = None
    try:
        resumen["intentos_viejos_borrados"] = limpiar_intentos_viejos(datos / "staging", a.fecha)
        tiendas = a.tienda or TIENDAS
        # Cada tienda es otro servidor: en paralelo, pero de a una página cada una.
        with ThreadPoolExecutor(max_workers=len(tiendas)) as ejecutor:
            tareas = {t: ejecutor.submit(novedades.recolectar, t, datos / "libros" / f"{t}.jsonl",
                                         maximo=a.maximo, avisar=registrar) for t in tiendas}
            resultados = {t: tarea.result() for t, tarea in tareas.items()}
        resumen["tiendas"] = resultados
        anotar_estado(estado, resultados, ahora())
        motivo = "pedido a mano" if a.instalar_ya or a.sin_instalar else toca_instalar(estado)
        if motivo:
            registrar(f"Se prepara la instalación: {motivo}.")
            if instalar(datos, a.fecha, resumen, a.sin_instalar):
                resumen["instalado"] = True
                estado["instalado"] = ahora()
                estado["sin_instalar"] = 0
        else:
            registrar(f"Hoy no se instala: {estado['sin_instalar']} novedades guardadas.")
        resumen["avisos"] = tiendas_sin_leer(estado)
        if resumen["avisos"]:
            falla = " ".join(resumen["avisos"])
    except Detener as motivo:
        resumen["detenido"] = falla = str(motivo)
    except Exception as error:
        resumen["detenido"] = f"Error inesperado: {type(error).__name__}: {error}"
        raise
    finally:
        resumen["fin"] = ahora()
        archivo_estado.write_text(json.dumps(estado, ensure_ascii=False, indent=2), encoding="utf-8")
        destino_resumen.write_text(json.dumps(resumen, ensure_ascii=False, indent=2), encoding="utf-8")
        limpiar_resumenes(destino_resumen.parent)
        registrar(f"Resumen: {destino_resumen}")
    if falla:
        registrar(f"REVISAR: {falla}")
        raise SystemExit(1)


if __name__ == "__main__":
    main()
