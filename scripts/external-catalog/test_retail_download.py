import unittest

from retail_download import canal_navegador, url_ascii


class UrlAsciiTest(unittest.TestCase):
    def test_codifica_la_enie_de_un_sitemap(self):
        self.assertEqual(url_ascii("https://www.farmalife.com.ar/pañales-bebe/p"),
                         "https://www.farmalife.com.ar/pa%C3%B1ales-bebe/p")

    def test_no_cambia_una_url_ascii_ni_lo_ya_codificado(self):
        url = "https://www.farmaplus.com.ar/api/catalog_system/pub/products/search?fq=alternateIds_Ean:7509546700465&_from=0"
        self.assertEqual(url_ascii(url), url)
        self.assertEqual(url_ascii("https://a.com/pa%C3%B1al/p"), "https://a.com/pa%C3%B1al/p")


class NavegadorTest(unittest.TestCase):
    def test_edge_solo_en_windows_y_chromium_en_el_servidor(self):
        self.assertEqual(canal_navegador("win32"), "msedge")
        self.assertIsNone(canal_navegador("linux"))


if __name__ == "__main__":
    unittest.main()
