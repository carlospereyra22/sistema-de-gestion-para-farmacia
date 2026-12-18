import hashlib
import json
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

import actualizar_mensual as mensual


class ActualizacionMensualTest(unittest.TestCase):
    def test_cuando_corresponde_instalar(self):
        hoy = datetime.now(timezone.utc)
        hace = lambda dias: (hoy - timedelta(days=dias)).isoformat()
        self.assertIn("primera", mensual.toca_instalar({}))
        self.assertIsNone(mensual.toca_instalar({"instalado": hace(30), "sin_instalar": 0}))
        self.assertIsNone(mensual.toca_instalar({"instalado": hace(2), "sin_instalar": 20}))
        self.assertIn("semana", mensual.toca_instalar({"instalado": hace(7), "sin_instalar": 1}))
        self.assertIn("300", mensual.toca_instalar({"instalado": hace(1), "sin_instalar": 300}))

    def test_avisa_si_una_tienda_lleva_muchos_dias_sin_leerse(self):
        hace = lambda dias: (datetime.now(timezone.utc) - timedelta(days=dias)).isoformat()
        caida = {"lista_leida": False, "motivo": "HTTP 403", "faltan": None, "cambiadas": 0}
        bien = {"lista_leida": True, "motivo": None, "faltan": 0, "cambiadas": 4}
        estado = mensual.anotar_estado({"sin_instalar": 3}, {"farmar": caida, "farmamix": bien}, hace(0))
        self.assertEqual(estado["sin_instalar"], 7)
        self.assertEqual(mensual.tiendas_sin_leer(estado), [])
        estado["tiendas"]["farmar"]["desde"] = hace(12)
        self.assertEqual(len(mensual.tiendas_sin_leer(estado)), 1)
        self.assertIn("farmar", mensual.tiendas_sin_leer(estado)[0])

    def correr_main(self, datos, resultados, instalar, *argumentos):
        with mock.patch.object(sys, "argv", ["x", "--datos", str(datos), "--fecha", "20261219", *argumentos]), \
                mock.patch.object(mensual.novedades, "recolectar", side_effect=lambda t, *a, **k: resultados(t)), \
                mock.patch.object(mensual, "instalar", side_effect=instalar) as llamada:
            try:
                mensual.main()
                codigo = 0
            except SystemExit as salida:
                codigo = salida.code
        resumen = json.loads((datos / "resumenes" / "20261219.json").read_text(encoding="utf-8"))
        estado = json.loads((datos / "estado.json").read_text(encoding="utf-8"))
        return codigo, resumen, estado, llamada.call_count

    def test_dos_tiendas_caidas_no_frenan_la_instalacion(self):
        def tienda(nombre):
            caida = nombre in ("farmar", "farmacorp")
            return {"lista_leida": not caida, "motivo": "HTTP 429" if caida else None, "faltan": None if caida else 0,
                    "cambiadas": 0 if caida else 5}
        with tempfile.TemporaryDirectory() as raiz:
            codigo, resumen, estado, veces = self.correr_main(Path(raiz), tienda, lambda *a: True)
            self.assertEqual((codigo, resumen["instalado"], veces), (0, True, 1))
            self.assertEqual(estado["sin_instalar"], 0)
            # Al otro día hay pocas novedades: se guardan y no se instala.
            codigo, resumen, estado, veces = self.correr_main(Path(raiz), tienda, lambda *a: True)
            self.assertEqual((codigo, resumen["instalado"], veces), (0, False, 0))
            self.assertEqual(estado["sin_instalar"], 15)

    def test_si_un_control_frena_las_novedades_quedan_para_la_proxima(self):
        def frena(*_):
            raise mensual.Detener("Faltarían 900 códigos")
        bien = {"lista_leida": True, "motivo": None, "faltan": 0, "cambiadas": 5}
        with tempfile.TemporaryDirectory() as raiz:
            codigo, resumen, estado, _ = self.correr_main(Path(raiz), lambda t: bien, frena)
            self.assertEqual(codigo, 1)
            self.assertIn("900", resumen["detenido"])
            self.assertEqual(estado["sin_instalar"], 25)
            self.assertNotIn("instalado", estado)

    def test_lee_codigos_de_candidatos(self):
        with tempfile.TemporaryDirectory() as raiz:
            archivo = Path(raiz) / "candidates.jsonl"
            archivo.write_text('{"gtin14": "07790000000010"}\n\n{"gtin14": "07790000000027"}\n', encoding="utf-8")
            self.assertEqual(mensual.gtins(archivo), {"07790000000010", "07790000000027"})
            self.assertEqual(mensual.gtins(Path(raiz) / "no-existe.jsonl"), set())

    def test_al_instalar_no_queda_nada_repetido_en_el_disco(self):
        with tempfile.TemporaryDirectory() as raiz:
            datos = Path(raiz)
            preparado = datos / "staging" / "refresh-20261219-prepared"
            for carpeta in (preparado, datos / "current", datos / "images", datos / "sources", datos / "libros", datos / "baseline"):
                carpeta.mkdir(parents=True)
                (carpeta / "candidates.jsonl").write_text(carpeta.name, encoding="utf-8")
            (datos / "current" / "viejo.json").write_text("{}", encoding="utf-8")
            for pesado in ("images.jsonl", "medicine-images.jsonl", "canonical.json", "inventory.jsonl"):
                (preparado / pesado).write_text("fotos", encoding="utf-8")
            mensual.promover(preparado, datos / "current")
            mensual.limpiar_lo_instalado(datos)
            self.assertEqual(sorted(p.name for p in datos.iterdir()), ["baseline", "current", "libros"])
            self.assertEqual([p.name for p in (datos / "current").iterdir()], ["candidates.jsonl"])
            self.assertEqual((datos / "current" / "candidates.jsonl").read_text(encoding="utf-8"), preparado.name)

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

    def test_conserva_solo_los_ultimos_resumenes(self):
        with tempfile.TemporaryDirectory() as raiz:
            carpeta = Path(raiz)
            for mes in range(1, 6):
                (carpeta / f"2026{mes:02d}01.json").write_text("{}", encoding="utf-8")
            mensual.limpiar_resumenes(carpeta, conservar=3)
            self.assertEqual(sorted(p.name for p in carpeta.glob("*.json")),
                             ["20260301.json", "20260401.json", "20260501.json"])

    def test_si_fallan_las_fotos_por_codigo_quedan_las_del_mes_anterior(self):
        with tempfile.TemporaryDirectory() as raiz:
            datos, preparado = Path(raiz) / "datos", Path(raiz) / "preparado"
            (datos / "current").mkdir(parents=True)
            preparado.mkdir()
            (datos / "current" / "code-images.jsonl").write_text('{"gtin14": "1"}\n', encoding="utf-8")
            (preparado / "code-images.jsonl").write_text("a medias", encoding="utf-8")
            with mock.patch.object(mensual, "correr", return_value=1):
                self.assertEqual(mensual.fotos_por_codigo(datos, preparado, Path(raiz) / "logs"), "fallo")
            self.assertEqual((preparado / "code-images.jsonl").read_text(encoding="utf-8"), '{"gtin14": "1"}\n')

    def test_sin_mes_anterior_una_falla_no_deja_fotos_a_medias(self):
        with tempfile.TemporaryDirectory() as raiz:
            datos, preparado = Path(raiz) / "datos", Path(raiz) / "preparado"
            preparado.mkdir()
            (preparado / "code-images.jsonl").write_text("a medias", encoding="utf-8")
            with mock.patch.object(mensual, "correr", return_value=1):
                mensual.fotos_por_codigo(datos, preparado, Path(raiz) / "logs")
            self.assertFalse((preparado / "code-images.jsonl").exists())


if __name__ == "__main__":
    unittest.main()
