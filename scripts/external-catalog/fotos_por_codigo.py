"""Fotos por código exacto desde tiendas argentinas que no se capturan (SISTEMA-163).

Muchas fichas vigentes no tienen foto porque ninguna de las tiendas capturadas
las vende (sobre todo las que vienen sólo de SEPA). Este paso busca cada código
sin foto en tiendas VTEX argentinas (Farmacity, Carrefour, Jumbo, Más Online) y
baja la foto de la variante cuyo EAN es exactamente ese código. No suma
productos ni cambia datos: sólo la foto, y la instalación la pone únicamente en
fichas que no tienen una propia.

Una búsqueda que falla o una tienda que pide bajar el ritmo nunca frena la
actualización: ese código queda sin foto y se vuelve a probar el mes siguiente.
Los códigos que ya encontraron foto el mes anterior la reutilizan sin consultar.
"""
import argparse
import json
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Lock, Semaphore

from retail_images import HOSTS, fetch_photo, new_client, previous_failures_of
from rules import gtin_error

LICENCIA = 'SOURCE_IMAGE_NO_OPEN_LICENSE_GRANTED'
# De la preferida a la última: primero una farmacia, después supermercados.
TIENDAS = (
    ('public_farmacity', 'https://www.farmacity.com'),
    ('public_carrefour', 'https://www.carrefour.com.ar'),
    ('public_jumbo', 'https://www.jumbo.com.ar'),
    ('public_masonline', 'https://www.masonline.com.ar'),
)
FUENTES = tuple(fuente for fuente, _ in TIENDAS)
PAUSA = .35
# Carteles "Imagen no disponible" que algunas tiendas publican como foto (huella
# de los bytes originales). Una imagen que se repite en códigos distintos
# también se descarta al final: una foto real es de un solo producto.
CARTELES = {
    'e005b4aa8f3ed53403e15431b31e879283bba7f0015621ba846293978d6ed86c',  # Jumbo, 17/12/2026
}


def sin_ceros(code):
    return (code or '').strip().lstrip('0')


def codigos_sin_foto(registros, con_foto):
    """Códigos vigentes sin foto: ni de su ficha ni de la descarga de fotos.
    Se omiten Open Beauty (licencia aparte) y las fichas con advertencias."""
    faltan = []
    for registro in registros:
        payload = registro['payload']
        if registro['beauty'] or payload.get('review_reason') or payload.get('image') or registro['gtin14'] in con_foto:
            continue
        if len(registro['gtin14']) != 14 or gtin_error(registro['gtin14']):
            continue
        faltan.append(registro['gtin14'])
    return sorted(set(faltan))


def fotos_de_la_respuesta(productos, gtin14):
    """Las fotos, en orden, de la variante cuyo EAN es exactamente el código:
    lista de (url, página)."""
    buscado = sin_ceros(gtin14)
    fotos = []
    for producto in productos if isinstance(productos, list) else []:
        for item in producto.get('items') or []:
            if sin_ceros(item.get('ean')) != buscado:
                continue
            for imagen in item.get('images') or []:
                url = imagen.get('imageUrl') or ''
                if url.startswith('https://') and url not in [f[0] for f in fotos]:
                    fotos.append((url, producto.get('link') or ''))
    return fotos


def buscar(client, origen, gtin14):
    """Consulta pública de VTEX por EAN. Devuelve la lista de (url, página)."""
    ean = sin_ceros(gtin14)
    url = f'{origen}/api/catalog_system/pub/products/search?fq=alternateIds_Ean:{urllib.parse.quote(ean)}'
    respuesta = client.get(url, headers={'Accept': 'application/json'})
    if respuesta.status_code == 429:
        raise PermissionError('429 Too Many Requests')
    if respuesta.status_code == 404:
        return []
    respuesta.raise_for_status()
    return fotos_de_la_respuesta(respuesta.json(), gtin14)


def sin_repetidas(fotos):
    """Descarta las imágenes idénticas en códigos distintos (un cartel nuevo o
    una foto genérica). Devuelve (buenas, descartadas para el informe)."""
    codigos = {}
    for foto in fotos:
        codigos.setdefault(foto['original_sha256'] or foto['sha256'], set()).add(foto['gtin14'])
    buenas, repetidas = [], []
    for foto in fotos:
        if len(codigos[foto['original_sha256'] or foto['sha256']]) > 1:
            repetidas.append({'gtin14': foto['gtin14'], 'source': foto['source'], 'url': foto['url'],
                              'original_sha256': foto['original_sha256']})
        else:
            buenas.append(foto)
    return buenas, repetidas


def leer_jsonl(path):
    if not path or not path.exists():
        return []
    return [json.loads(linea) for linea in path.read_text(encoding='utf-8').splitlines() if linea.strip()]


def run(prepared, cache, anterior=None, limite=None):
    cache.mkdir(parents=True, exist_ok=True)
    registros = json.loads((prepared / 'canonical.json').read_text(encoding='utf-8'))
    con_foto = {fila['gtin14'] for fila in leer_jsonl(prepared / 'images.jsonl')}
    faltan = codigos_sin_foto(registros, con_foto)
    if limite:
        faltan = faltan[:limite]
    previas = {fila['gtin14']: fila for fila in leer_jsonl(anterior) if fila.get('source') in FUENTES}
    reporte = prepared / 'code-image-report.json'
    # Sólo las fallas de fotos; las búsquedas fallidas se reintentan siempre.
    fallas_previas = previous_failures_of(reporte)
    limites_fotos = {host: Semaphore(4) for host in HOSTS}
    limites_tiendas = {fuente: Semaphore(2) for fuente in FUENTES}
    pausadas = set()
    candado = Lock()
    client = new_client()

    def bajar(gtin14, fuente, url, pagina):
        foto = fetch_photo(url, cache, client, limites_fotos, fallas_previas)
        if 'error' in foto or foto.get('original_sha256') in CARTELES:
            return None
        return {'gtin14': gtin14, 'source': fuente, 'source_ref': pagina, 'url': url,
                'sha256': foto['sha256'], 'original_sha256': foto.get('original_sha256', ''),
                'data_url': foto['data_url'], 'license': LICENCIA}

    def resolver(gtin14):
        errores = []
        previa = previas.get(gtin14)
        if previa:
            try:
                foto = bajar(gtin14, previa['source'], previa['url'], previa.get('source_ref', ''))
                if foto:
                    return foto, 'reutilizada', errores
            except Exception as error:
                errores.append({'gtin14': gtin14, 'url': previa['url'], 'error': type(error).__name__ + ': ' + str(error)})
        for fuente, origen in TIENDAS:
            if fuente in pausadas:
                continue
            try:
                with limites_tiendas[fuente]:
                    time.sleep(PAUSA)
                    hallada = buscar(client, origen, gtin14)
            except PermissionError:
                # La tienda pidió bajar el ritmo: no se le consulta más en esta corrida.
                with candado:
                    pausadas.add(fuente)
                errores.append({'gtin14': gtin14, 'source': fuente, 'error': '429 Too Many Requests'})
                continue
            except Exception as error:
                errores.append({'gtin14': gtin14, 'source': fuente, 'error': type(error).__name__ + ': ' + str(error)})
                continue
            for url, pagina in hallada:
                try:
                    foto = bajar(gtin14, fuente, url, pagina)
                except Exception as error:
                    errores.append({'gtin14': gtin14, 'url': url, 'error': type(error).__name__ + ': ' + str(error)})
                    continue
                if foto:
                    return foto, 'nueva', errores
        return None, 'sin_foto', errores

    buenas, fallidas = [], []
    conteo = {'nueva': 0, 'reutilizada': 0, 'sin_foto': 0}
    with ThreadPoolExecutor(max_workers=8) as executor:
        for indice, (foto, estado, errores) in enumerate(executor.map(resolver, faltan), 1):
            conteo[estado] += 1
            fallidas.extend(errores)
            if foto:
                buenas.append(foto)
            if indice % 200 == 0:
                print('fotos por codigo', indice, '/', len(faltan), 'con foto', len(buenas), flush=True)
    client.close()
    buenas, repetidas = sin_repetidas(buenas)
    conteo['sin_foto'] += len(repetidas)
    buenas.sort(key=lambda fila: fila['gtin14'])
    with (prepared / 'code-images.jsonl').open('w', encoding='utf-8') as salida:
        for fila in buenas:
            salida.write(json.dumps(fila) + '\n')
    por_fuente = {}
    for fila in buenas:
        por_fuente[fila['source']] = por_fuente.get(fila['source'], 0) + 1
    reporte.write_text(json.dumps({'codigos_sin_foto': len(faltan), 'con_foto': len(buenas), 'por_estado': conteo,
                                   'por_fuente': por_fuente, 'tiendas_pausadas': sorted(pausadas),
                                   'repetidas_descartadas': repetidas,
                                   'failed_requests': [f for f in fallidas if 'url' in f],
                                   'busquedas_fallidas': [f for f in fallidas if 'url' not in f]}, indent=2), encoding='utf-8')
    print('Fotos por codigo', len(buenas), 'de', len(faltan), por_fuente, 'pausadas', sorted(pausadas))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('prepared', type=Path)
    parser.add_argument('--cache', type=Path, required=True)
    parser.add_argument('--anterior', type=Path, help='code-images.jsonl de la captura vigente')
    parser.add_argument('--limite', type=int, help='Sólo los primeros N códigos (pruebas)')
    args = parser.parse_args()
    run(args.prepared, args.cache, args.anterior, args.limite)
