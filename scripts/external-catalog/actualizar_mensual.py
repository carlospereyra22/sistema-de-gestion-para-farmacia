"""Actualización mensual del catálogo externo (SISTEMA-113).

Descarga las 5 tiendas, prepara, baja fotos, audita e instala SÓLO si los
controles dan bien; si no, no toca la base y deja el motivo en el resumen.
Sólo suma: las fichas que una tienda ya no publica quedan como históricas
(retail_prepare --previous). Nunca toca la base comercial ni los aportes de las
farmacias (esquema aporte_farmacia).

Uso (desde la raíz del repo o desde el servidor):
  uv run --python 3.12 --with playwright --with httpx --with pillow --with openpyxl \
    --with "psycopg[binary]" python scripts/external-catalog/actualizar_mensual.py \
    --datos data/external-catalog [--fecha AAAAMMDD] [--sin-instalar]

En el servidor, CATALOGO_DATABASE_URL y CATALOGO_RESPALDOS indican la base y la
carpeta de respaldos (ver install.py). Una corrida cortada se retoma con la
misma --fecha: las descargas reutilizan lo ya bajado.
"""
import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

AQUI = Path(__file__).resolve().parent
TIENDAS = ["farmalife", "farmaplus", "farmar", "farmamix", "farmacorp"]
# Una tienda que devuelve menos que esto respecto de la vez anterior se toma
# como sitio caído o cambiado: no se instala nada.
COBERTURA_MINIMA = 0.90
ESPERAS_429_MIN = [10, 20, 40]
BAJAS_MAXIMAS = 0.01
BAJAS_MAXIMAS_MINIMO = 50
RESUMENES_CONSERVADOS = 24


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


def fue_429(registro: Path):
    try:
        cola = registro.read_text(encoding="utf-8", errors="replace")[-4000:]
    except FileNotFoundError:
        return False
    return "429" in cola and "Too Many Requests" in cola


def descargar(tienda, destino: Path, registros: Path):
    registro = registros / f"{tienda}.log"
    if tienda == "farmamix":
        argumentos = [AQUI / "farmamix_download.py", "--output", destino]
    else:
        argumentos = [AQUI / "retail_download.py", tienda, "--output", destino]
    for intento, espera in enumerate([0, *ESPERAS_429_MIN]):
        if espera:
            registrar(f"{tienda}: la tienda pidió bajar el ritmo; espero {espera} min y retomo.")
            time.sleep(espera * 60)
        if correr(argumentos, registro) == 0:
            return
        if not fue_429(registro):
            break
    raise Detener(f"No se pudo descargar {tienda}. Ver {registro}.")


def productos(cobertura: Path):
    try:
        datos = json.loads(cobertura.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None
    return datos.get("products")


def gtins(candidatos: Path):
    if not candidatos.exists():
        return set()
    with candidatos.open(encoding="utf-8") as archivo:
        return {json.loads(linea)["gtin14"] for linea in archivo if linea.strip()}


def sin_captura_permitida(tienda, sin_captura, datos: Path):
    """Una tienda sin descarga ni captura anterior sólo se tolera si es la única
    y si hay fichas instaladas para conservar; si no, no se instala."""
    if sin_captura:
        raise Detener(f"{tienda}: sin descarga ni captura anterior, y ya falta {', '.join(sin_captura)}.")
    if not (datos / "current" / "candidates.jsonl").exists():
        raise Detener(f"{tienda}: sin descarga ni captura anterior, y no hay fichas instaladas para conservar.")


def controlar_cobertura(datos: Path, refresco: Path, sin_captura=()):
    detalle = {}
    for tienda in [t for t in TIENDAS if t not in sin_captura]:
        antes = productos(datos / "sources" / tienda / "coverage.json")
        despues = productos(refresco / tienda / "coverage.json")
        detalle[tienda] = {"antes": antes, "ahora": despues}
        if not despues:
            raise Detener(f"{tienda}: la descarga no dejó cobertura.")
        if antes and despues < antes * COBERTURA_MINIMA:
            raise Detener(f"{tienda}: devolvió {despues} productos contra {antes} de la vez anterior.")
    return detalle


def usar_captura_anterior(anterior: Path, destino: Path):
    """Reemplaza una descarga incompleta por la captura vigente de esa tienda."""
    if destino.exists():
        shutil.rmtree(destino)
    shutil.copytree(anterior, destino)


def promover(origen: Path, destino: Path, anterior: Path):
    """Reemplaza destino por origen; conserva sólo la versión inmediata anterior."""
    if anterior.exists():
        shutil.rmtree(anterior)
    if destino.exists():
        destino.rename(anterior)
    shutil.copytree(origen, destino)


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


def limpiar_cache_fotos(cache: Path, instalado: Path):
    """Deja en la caché sólo las fotos que usa la captura instalada: las de
    fichas que salieron o cambiaron de foto no se acumulan mes a mes."""
    usadas = set()
    for nombre in ("images.jsonl", "medicine-images.jsonl", "code-images.jsonl"):
        archivo = instalado / nombre
        if not archivo.exists():
            continue
        with archivo.open(encoding="utf-8") as filas:
            for linea in filas:
                if linea.strip():
                    url = json.loads(linea)["url"]
                    usadas.add(hashlib.sha256(url.encode()).hexdigest() + ".json")
    # Sin ninguna foto usada algo anda mal: no se vacía la caché entera.
    if not usadas or not cache.exists():
        return 0
    borradas = 0
    for foto in cache.glob("*.json"):
        if foto.name not in usadas:
            foto.unlink()
            borradas += 1
    return borradas


def limpiar_resumenes(carpeta: Path, conservar=RESUMENES_CONSERVADOS):
    """Conserva sólo los últimos resúmenes (uno por corrida)."""
    resumenes = sorted(carpeta.glob("*.json"))
    for viejo in resumenes[:-conservar] if len(resumenes) > conservar else []:
        viejo.unlink()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--datos", type=Path, required=True)
    parser.add_argument("--fecha", default=datetime.now().strftime("%Y%m%d"))
    parser.add_argument("--sin-instalar", action="store_true",
                        help="Prepara y audita, pero no toca la base")
    parser.add_argument("--usar-anterior", action="append", default=[], choices=TIENDAS,
                        help="No descarga esa tienda: usa su captura vigente")
    a = parser.parse_args()
    datos = a.datos.resolve()
    refresco = datos / "staging" / f"refresh-{a.fecha}"
    preparado = datos / "staging" / f"refresh-{a.fecha}-prepared"
    registros = refresco / "logs"
    resumen = {"fecha": a.fecha, "inicio": ahora(), "instalado": False}
    destino_resumen = datos / "resumenes" / f"{a.fecha}.json"
    destino_resumen.parent.mkdir(parents=True, exist_ok=True)
    try:
        resumen["intentos_viejos_borrados"] = limpiar_intentos_viejos(datos / "staging", a.fecha)
        resumen["captura_anterior"] = []
        resumen["sin_captura"] = []
        for tienda in TIENDAS:
            try:
                if tienda in a.usar_anterior:
                    raise Detener(f"{tienda}: se pidió no descargarla.")
                registrar(f"Descargando {tienda}...")
                descargar(tienda, refresco, registros)
            except Detener as motivo:
                # Una tienda caída o que no deja descargar no frena a las demás:
                # sigue con su captura anterior y queda anotado.
                anterior = datos / "sources" / tienda
                if (anterior / "coverage.json").exists():
                    registrar(f"{motivo} Se usa su captura anterior.")
                    usar_captura_anterior(anterior, refresco / tienda)
                    resumen["captura_anterior"].append(tienda)
                    continue
                # Sin captura anterior (Farmar bloqueó su API el 17/12/2026): sus
                # fichas instaladas se conservan como históricas (--previous).
                sin_captura_permitida(tienda, resumen["sin_captura"], datos)
                registrar(f"{motivo} Sin captura anterior: se conservan sus fichas instaladas.")
                if (refresco / tienda).exists():
                    shutil.rmtree(refresco / tienda)
                resumen["sin_captura"].append(tienda)
        resumen["tiendas"] = controlar_cobertura(datos, refresco, resumen["sin_captura"])

        registrar("Preparando las fichas...")
        anteriores = gtins(datos / "current" / "candidates.jsonl")
        preparar = [AQUI / "retail_prepare.py", "--retail", refresco,
                    "--baseline", datos / "baseline" / "candidates.jsonl",
                    "--output", preparado, "--full-retail-catalog"]
        if resumen["sin_captura"]:
            preparar += ["--sources", *[t for t in TIENDAS if t not in resumen["sin_captura"]]]
        if anteriores:
            preparar += ["--previous", datos / "current" / "candidates.jsonl"]
        if correr(preparar, registros / "preparar.log"):
            raise Detener("Falló la preparación.")
        registrar("Bajando fotos nuevas...")
        if correr([AQUI / "retail_images.py", preparado, "--cache", datos / "images"],
                  registros / "fotos.log"):
            raise Detener("Falló la descarga de fotos.")
        # Fotos de medicamentos (SISTEMA-122): una foto que no baja no frena nada.
        registrar("Bajando fotos de medicamentos...")
        if correr([AQUI / "medicine_images.py", preparado, "--cache", datos / "images"],
                  registros / "fotos-medicamentos.log"):
            raise Detener("Falló la descarga de fotos de medicamentos.")
        registrar("Buscando fotos por código para las fichas sin foto...")
        resumen["fotos_por_codigo"] = fotos_por_codigo(datos, preparado, registros)
        registrar("Auditando la cobertura...")
        if correr([AQUI / "coverage_audit.py", refresco, preparado], registros / "auditoria.log"):
            raise Detener("La auditoría de cobertura no cerró.")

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
        if a.sin_instalar:
            registrar("Preparado y auditado; no se instala (--sin-instalar).")
            return
        registrar("Instalando (con respaldo previo)...")
        if correr([AQUI / "install.py", preparado, "--manifest", preparado / "manifest.json"],
                  registros / "instalar.log"):
            raise Detener("Falló la instalación; la base quedó como estaba.")
        if correr([AQUI / "catalog_readiness.py", preparado], registros / "verificar.log"):
            raise Detener("Se instaló, pero la verificación posterior falló: revisar.")
        for tienda in [t for t in TIENDAS if t not in resumen["sin_captura"]]:
            promover(refresco / tienda, datos / "sources" / tienda,
                     datos / "staging" / f"anterior-sources-{tienda}")
        promover(preparado, datos / "current", datos / "staging" / "anterior-current")
        resumen["instalado"] = True
        # Lo de esta corrida ya quedó copiado en sources/ y current/.
        shutil.rmtree(refresco)
        shutil.rmtree(preparado)
        resumen["fotos_viejas_borradas"] = limpiar_cache_fotos(datos / "images", datos / "current")
        registrar(f"Listo: {resumen['codigos']['nuevos']} códigos nuevos.")
    except Detener as motivo:
        resumen["detenido"] = str(motivo)
        registrar(f"NO SE INSTALÓ: {motivo}")
        raise SystemExit(1)
    finally:
        resumen["fin"] = ahora()
        destino_resumen.write_text(json.dumps(resumen, ensure_ascii=False, indent=2), encoding="utf-8")
        limpiar_resumenes(destino_resumen.parent)
        registrar(f"Resumen: {destino_resumen}")


if __name__ == "__main__":
    main()
