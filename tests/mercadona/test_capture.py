import importlib.util
import unittest
from pathlib import Path
SPEC=importlib.util.spec_from_file_location("mercadona_capture",Path("scripts/mercadona/capture.py"))
MODULE=importlib.util.module_from_spec(SPEC); SPEC.loader.exec_module(MODULE)
class Tests(unittest.TestCase):
    def test_category_ids(self):
        self.assertEqual(MODULE.category_ids({"results":[{"categories":[{"id":12},{"id":13}]},{"categories":[{"id":14}]}]}),[12,13,14])
    def test_recursive_product_ids(self):
        p={"categories":[{"products":[{"id":"101"},{"id":"102"}],"children":[{"products":[{"id":"103"}]}]}]}
        self.assertEqual(MODULE.product_ids(p),{"101","102","103"})
    def test_normalize_price_and_postal_code(self):
        p={"id":"101","display_name":"Test","price_instructions":{"bulk_price":"2.50","unit_price":"5.00","unit_size":"500 g","reference_format":"1 kg"}}
        row=MODULE.normalize(p,["Pan"],"2026-11-29T03:00:00+00:00","bcn1")
        self.assertEqual(row["price_eur"],2.5); self.assertEqual(row["unit_price_eur"],5.0)
        self.assertEqual(row["postal_code"],"08620"); self.assertEqual(row["warehouse"],"bcn1")
if __name__=="__main__": unittest.main()
