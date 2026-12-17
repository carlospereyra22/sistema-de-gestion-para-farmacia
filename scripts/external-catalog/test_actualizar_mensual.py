import json
import tempfile
import unittest
from pathlib import Path

import actualizar_mensual as mensual


def cobertura(carpeta: Path, tienda: str, cantidad: int):
    destino = carpeta / tienda
    destino.mkdir(parents=True, exist_ok=True)
    (destino / "coverage.json").write_text(json.dumps({"products": cantidad}), encoding="utf-8")


class ActualizacionMensualTest(unittest.TestCase):
    def test_acepta_tiendas_que_crecen_o_bajan_poco(self):
        with tempfile.TemporaryDirectory() as raiz:
            datos, refresco = Path(raiz) / "datos", Path(raiz) / "refresco"
            for tienda in mensual.TIENDAS:
                cobertura(datos / "sources", tienda, 1000)
                cobertura(refresco, tienda, 950 if tienda == "farmamix" else 1100)
            detalle = mensual.controlar_cobertura(datos, refresco)
            self.assertEqual(detalle["farmamix"], {"antes": 1000, "ahora": 950})

    def test_frena_si_una_tienda_devuelve_mucho_menos(self):
        with tempfile.TemporaryDirectory() as raiz:
            datos, refresco = Path(raiz) / "datos", Path(raiz) / "refresco"
            for tienda in mensual.TIENDAS:
                cobertura(datos / "sources", tienda, 1000)
                cobertura(refresco, tienda, 400 if tienda == "farmar" else 1000)
            with self.assertRaisesRegex(mensual.Detener, "farmar"):
                mensual.controlar_cobertura(datos, refresco)

    def test_frena_si_una_tienda_no_dejo_cobertura(self):
        with tempfile.TemporaryDirectory() as raiz:
            datos, refresco = Path(raiz) / "datos", Path(raiz) / "refresco"
            for tienda in mensual.TIENDAS[:-1]:
                cobertura(refresco, tienda, 10)
            with self.assertRaises(mensual.Detener):
                mensual.controlar_cobertura(datos, refresco)

    def test_lee_codigos_de_candidatos(self):
        with tempfile.TemporaryDirectory() as raiz:
            archivo = Path(raiz) / "candidates.jsonl"
            archivo.write_text('{"gtin14": "07790000000010"}\n\n{"gtin14": "07790000000027"}\n', encoding="utf-8")
            self.assertEqual(mensual.gtins(archivo), {"07790000000010", "07790000000027"})
            self.assertEqual(mensual.gtins(Path(raiz) / "no-existe.jsonl"), set())

    def test_promover_conserva_solo_la_version_anterior(self):
        with tempfile.TemporaryDirectory() as raiz:
            raiz = Path(raiz)
            for nombre, texto in [("nuevo", "3"), ("actual", "2"), ("anterior", "1")]:
                (raiz / nombre).mkdir()
                (raiz / nombre / "dato.txt").write_text(texto, encoding="utf-8")
            mensual.promover(raiz / "nuevo", raiz / "actual", raiz / "anterior")
            self.assertEqual((raiz / "actual" / "dato.txt").read_text(encoding="utf-8"), "3")
            self.assertEqual((raiz / "anterior" / "dato.txt").read_text(encoding="utf-8"), "2")
            self.assertTrue((raiz / "nuevo" / "dato.txt").exists())

    def test_una_tienda_caida_sigue_con_su_captura_anterior(self):
        with tempfile.TemporaryDirectory() as raiz:
            raiz = Path(raiz)
            cobertura(raiz / "sources", "farmacorp", 16534)
            (raiz / "refresco" / "farmacorp").mkdir(parents=True)
            (raiz / "refresco" / "farmacorp" / "a-medias.json").write_text("{}", encoding="utf-8")
            mensual.usar_captura_anterior(raiz / "sources" / "farmacorp", raiz / "refresco" / "farmacorp")
            self.assertEqual(mensual.productos(raiz / "refresco" / "farmacorp" / "coverage.json"), 16534)
            self.assertFalse((raiz / "refresco" / "farmacorp" / "a-medias.json").exists())

    def test_detecta_el_pedido_de_bajar_el_ritmo(self):
        with tempfile.TemporaryDirectory() as raiz:
            registro = Path(raiz) / "farmacorp.log"
            registro.write_text("urllib.error.HTTPError: HTTP Error 429: Too Many Requests\n", encoding="utf-8")
            self.assertTrue(mensual.fue_429(registro))
            registro.write_text("HTTP Error 500\n", encoding="utf-8")
            self.assertFalse(mensual.fue_429(registro))

    def test_borra_corridas_de_otras_fechas_y_conserva_la_actual(self):
        with tempfile.TemporaryDirectory() as raiz:
            staging = Path(raiz) / "staging"
            for nombre in ["refresh-20261101", "refresh-20261101-prepared", "refresh-20261201",
                           "refresh-20261201-prepared", "anterior-current"]:
                (staging / nombre).mkdir(parents=True)
            borradas = mensual.limpiar_intentos_viejos(staging, "20261201")
            self.assertEqual(borradas, ["refresh-20261101", "refresh-20261101-prepared"])
            self.assertEqual(sorted(p.name for p in staging.iterdir()),
                             ["anterior-current", "refresh-20261201", "refresh-20261201-prepared"])
            self.assertEqual(mensual.limpiar_intentos_viejos(Path(raiz) / "no-existe", "20261201"), [])

    def test_la_cache_de_fotos_conserva_solo_las_usadas(self):
        with tempfile.TemporaryDirectory() as raiz:
            raiz = Path(raiz)
            cache, instalado = raiz / "images", raiz / "current"
            cache.mkdir()
            instalado.mkdir()
            urls = ["https://a/1.jpg", "https://a/2.jpg", "https://a/vieja.jpg"]
            for url in urls:
                (cache / (mensual.hashlib.sha256(url.encode()).hexdigest() + ".json")).write_text("{}", encoding="utf-8")
            (instalado / "images.jsonl").write_text(json.dumps({"url": urls[0]}) + "\n", encoding="utf-8")
            (instalado / "medicine-images.jsonl").write_text(json.dumps({"url": urls[1]}) + "\n\n", encoding="utf-8")
            self.assertEqual(mensual.limpiar_cache_fotos(cache, instalado), 1)
            self.assertEqual(len(list(cache.glob("*.json"))), 2)

    def test_sin_fotos_usadas_no_vacia_la_cache(self):
        with tempfile.TemporaryDirectory() as raiz:
            raiz = Path(raiz)
            (raiz / "images").mkdir()
            (raiz / "images" / "foto.json").write_text("{}", encoding="utf-8")
            self.assertEqual(mensual.limpiar_cache_fotos(raiz / "images", raiz / "current"), 0)
            self.assertTrue((raiz / "images" / "foto.json").exists())

    def test_conserva_solo_los_ultimos_resumenes(self):
        with tempfile.TemporaryDirectory() as raiz:
            carpeta = Path(raiz)
            for mes in range(1, 6):
                (carpeta / f"2026{mes:02d}01.json").write_text("{}", encoding="utf-8")
            mensual.limpiar_resumenes(carpeta, conservar=3)
            self.assertEqual(sorted(p.name for p in carpeta.glob("*.json")),
                             ["20260301.json", "20260401.json", "20260501.json"])


if __name__ == "__main__":
    unittest.main()
