"""Fotos por código exacto de tiendas que no se capturan (SISTEMA-163)."""
import base64
import hashlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from PIL import Image

import fotos_por_codigo
from fotos_por_codigo import CARTELES, FUENTES, codigos_sin_foto, fotos_de_la_respuesta, sin_repetidas
from image_payload import CODE_SOURCES, attach_code_image
from retail_images import permitted

JABON = '07509546700465'


def registro(gtin14=JABON, beauty=False, **payload):
    return {'gtin14': gtin14, 'beauty': beauty, 'payload': dict({'fingerprint': 'f'}, **payload), 'evidence': []}


def foto(gtin14=JABON, source='public_farmacity'):
    salida = io.BytesIO()
    Image.new('RGB', (4, 4), 'white').save(salida, 'JPEG')
    crudo = salida.getvalue()
    return {'gtin14': gtin14, 'source': source, 'source_ref': 'https://www.farmacity.com/jabon/p',
            'url': 'https://farmacityar.vteximg.com.br/arquivos/ids/1/jabon.jpg', 'license': 'SOURCE_IMAGE_NO_OPEN_LICENSE_GRANTED',
            'sha256': hashlib.sha256(crudo).hexdigest(), 'data_url': 'data:image/jpeg;base64,' + base64.b64encode(crudo).decode()}


def producto(ean, url='https://farmacityar.vteximg.com.br/arquivos/ids/1/a.jpg'):
    return {'link': 'https://www.farmacity.com/jabon/p', 'items': [{'ean': ean, 'images': [{'imageUrl': url}]}]}


class EligeLosCodigosSinFoto(unittest.TestCase):
    def test_solo_fichas_sin_foto_ni_advertencias_y_fuera_de_open_beauty(self):
        registros = [
            registro(),
            registro('07791293046273', image={'url': 'x'}),
            registro('07798184230308'),
            registro('07790520029539', review_reason='brand_conflict'),
            registro('03600523614622', beauty=True),
        ]
        self.assertEqual(codigos_sin_foto(registros, {'07798184230308'}), [JABON])

    def test_descarta_codigos_invalidos(self):
        self.assertEqual(codigos_sin_foto([registro('07509546700466')], set()), [])


class ElijeLaFotoDeLaRespuesta(unittest.TestCase):
    def test_usa_la_variante_con_el_mismo_ean_aunque_tenga_otros_ceros(self):
        respuesta = [producto('7509546700465')]
        self.assertEqual(fotos_de_la_respuesta(respuesta, JABON),
                         [('https://farmacityar.vteximg.com.br/arquivos/ids/1/a.jpg', 'https://www.farmacity.com/jabon/p')])

    def test_no_usa_otra_variante_ni_respuestas_raras(self):
        self.assertEqual(fotos_de_la_respuesta([producto('7509546700466')], JABON), [])
        self.assertEqual(fotos_de_la_respuesta([producto('7509546700465', url='http://inseguro/a.jpg')], JABON), [])
        self.assertEqual(fotos_de_la_respuesta({'error': 'x'}, JABON), [])
        self.assertEqual(fotos_de_la_respuesta([], JABON), [])

    def test_devuelve_todas_las_fotos_de_la_variante_en_orden(self):
        variante = producto('7509546700465')
        variante['items'][0]['images'].append({'imageUrl': 'https://farmacityar.vteximg.com.br/arquivos/ids/2/b.jpg'})
        self.assertEqual([u for u, _ in fotos_de_la_respuesta([variante], JABON)],
                         ['https://farmacityar.vteximg.com.br/arquivos/ids/1/a.jpg', 'https://farmacityar.vteximg.com.br/arquivos/ids/2/b.jpg'])


class DescartaCartelesYRepetidas(unittest.TestCase):
    def test_una_imagen_identica_en_dos_codigos_se_descarta(self):
        fotos = [dict(foto(), original_sha256='a'), dict(foto('07798184230308'), original_sha256='a'),
                 dict(foto('07791293046273'), original_sha256='b')]
        buenas, repetidas = sin_repetidas(fotos)
        self.assertEqual([f['gtin14'] for f in buenas], ['07791293046273'])
        self.assertEqual(sorted(r['gtin14'] for r in repetidas), [JABON, '07798184230308'])


class InstalaLaFotoPorCodigo(unittest.TestCase):
    def test_pone_la_foto_en_una_ficha_sin_foto(self):
        ficha = registro()
        self.assertTrue(attach_code_image(ficha, foto()))
        self.assertEqual(ficha['payload']['image']['source'], 'public_farmacity')
        self.assertNotIn('gtin14', ficha['payload']['image'])

    def test_nunca_pisa_una_foto_propia_ni_toca_fichas_con_advertencias(self):
        propia = registro(image={'url': 'propia'})
        self.assertFalse(attach_code_image(propia, foto()))
        self.assertEqual(propia['payload']['image'], {'url': 'propia'})
        self.assertFalse(attach_code_image(registro(review_reason='conflict'), foto()))
        self.assertFalse(attach_code_image(registro(beauty=True), foto()))
        self.assertFalse(attach_code_image(registro(), None))

    def test_rechaza_otro_codigo_otra_tienda_o_una_foto_alterada(self):
        with self.assertRaises(ValueError):
            attach_code_image(registro(), foto(gtin14='07798184230308'))
        with self.assertRaises(ValueError):
            attach_code_image(registro(), foto(source='public_farmacorp'))
        alterada = foto()
        alterada['sha256'] = '0' * 64
        with self.assertRaises(ValueError):
            attach_code_image(registro(), alterada)

    def test_las_tiendas_del_paso_y_de_la_instalacion_son_las_mismas(self):
        self.assertEqual(FUENTES, CODE_SOURCES)

    def test_las_fotos_de_esas_tiendas_estan_permitidas(self):
        for url in ['https://farmacityar.vteximg.com.br/arquivos/ids/1/a.jpg', 'https://carrefourar.vteximg.com.br/arquivos/ids/1/a.jpg',
                    'https://jumboargentina.vteximg.com.br/arquivos/ids/1/a.jpg', 'https://masonlineprod.vteximg.com.br/arquivos/ids/1/a.jpg']:
            self.assertTrue(permitted(url), url)


class Corrida(unittest.TestCase):
    """El paso completo con las tiendas y las fotos simuladas."""

    def correr(self, buscar, anterior=None, fetch=None):
        carpeta = Path(tempfile.mkdtemp())
        (carpeta / 'canonical.json').write_text(json.dumps([registro(), registro('07798184230308')]), encoding='utf-8')
        bajada = foto()

        def bajar(url, *args):
            return {'sha256': bajada['sha256'], 'original_sha256': 'orig-' + url, 'data_url': bajada['data_url']}
        with mock.patch.object(fotos_por_codigo, 'buscar', side_effect=buscar), \
                mock.patch.object(fotos_por_codigo, 'fetch_photo', side_effect=fetch or bajar), \
                mock.patch.object(fotos_por_codigo, 'PAUSA', 0):
            fotos_por_codigo.run(carpeta, carpeta / 'cache', anterior)
        filas = [json.loads(l) for l in (carpeta / 'code-images.jsonl').read_text(encoding='utf-8').splitlines()]
        return filas, json.loads((carpeta / 'code-image-report.json').read_text(encoding='utf-8'))

    def test_prueba_las_tiendas_en_orden_y_se_queda_con_la_primera_que_tiene_foto(self):
        consultas = []

        def buscar(client, origen, gtin14):
            consultas.append((origen, gtin14))
            if gtin14 == JABON and 'carrefour' in origen:
                return [('https://carrefourar.vteximg.com.br/arquivos/ids/1/a.jpg', 'https://www.carrefour.com.ar/jabon/p')]
            return []
        filas, reporte = self.correr(buscar)
        self.assertEqual([(f['gtin14'], f['source']) for f in filas], [(JABON, 'public_carrefour')])
        self.assertEqual([o for o, g in consultas if g == JABON], ['https://www.farmacity.com', 'https://www.carrefour.com.ar'])
        self.assertEqual(reporte['por_estado'], {'nueva': 1, 'reutilizada': 0, 'sin_foto': 1})

    def test_una_tienda_que_pide_bajar_el_ritmo_se_saltea_sin_frenar(self):
        def buscar(client, origen, gtin14):
            if 'farmacity' in origen:
                raise PermissionError('429 Too Many Requests')
            return [(f'https://{origen[12:20]}.vteximg.com.br/{gtin14}.jpg', origen)]
        filas, reporte = self.correr(buscar)
        self.assertEqual([f['source'] for f in filas], ['public_carrefour', 'public_carrefour'])
        self.assertEqual(reporte['tiendas_pausadas'], ['public_farmacity'])
        self.assertTrue(all('url' in f for f in reporte['failed_requests']))

    def test_reutiliza_la_foto_del_mes_anterior_sin_consultar(self):
        anterior = Path(tempfile.mkdtemp()) / 'code-images.jsonl'
        anterior.write_text(json.dumps(foto()) + '\n', encoding='utf-8')
        consultas = []

        def buscar(client, origen, gtin14):
            consultas.append(gtin14)
            return []
        filas, reporte = self.correr(buscar, anterior)
        self.assertEqual([f['gtin14'] for f in filas], [JABON])
        self.assertNotIn(JABON, consultas)
        self.assertEqual(reporte['por_estado']['reutilizada'], 1)

    def test_saltea_el_cartel_de_imagen_no_disponible_y_prueba_la_siguiente(self):
        cartel = next(iter(CARTELES))

        def buscar(client, origen, gtin14):
            if gtin14 != JABON:
                return []
            return [(origen + '/cartel.jpg', origen), (origen + '/real.jpg', origen)] if 'farmacity' in origen else []

        def bajar(url, *args):
            bajada = foto()
            return {'sha256': bajada['sha256'], 'original_sha256': cartel if 'cartel' in url else 'real',
                    'data_url': bajada['data_url']}
        filas, _ = self.correr(buscar, fetch=bajar)
        self.assertEqual([f['url'] for f in filas], ['https://www.farmacity.com/real.jpg'])


if __name__ == '__main__':
    unittest.main()
