import importlib.util
import unittest
from pathlib import Path
from bs4 import BeautifulSoup

SPEC = importlib.util.spec_from_file_location("aldi_capture", Path("scripts/aldi/capture.py"))
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

class CaptureParsingTests(unittest.TestCase):
    def test_extracts_product_card_with_price_and_format(self):
        html = """
        <article class="product-card">
          <h2>Brócoli</h2>
          <span class="price">0,89 €</span>
          <p>500 g aprox. unidad kg = 1,78</p>
        </article>
        """
        records = {}
        MODULE.extract(BeautifulSoup(html, "html.parser"), "https://www.aldi.es/productos/test.html", "2026-11-29T00:00:00+00:00", records)
        self.assertEqual(len(records), 1)
        product = next(iter(records.values()))
        self.assertEqual(product["name"], "Brócoli")
        self.assertEqual(product["price_eur"], 0.89)
        self.assertEqual(product["format"], "500 g")

    def test_ignores_cards_without_a_price(self):
        html = '<article class="product-card"><h2>Producto sin precio</h2></article>'
        records = {}
        MODULE.extract(BeautifulSoup(html, "html.parser"), "https://www.aldi.es/productos/test.html", "2026-11-29T00:00:00+00:00", records)
        self.assertEqual(records, {})

if __name__ == "__main__":
    unittest.main()
