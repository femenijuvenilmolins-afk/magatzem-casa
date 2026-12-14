import csv, datetime as dt, json, pathlib, tempfile, unittest
from scripts.mercadona import capture
from scripts.pilot import cards
ROOT=pathlib.Path(__file__).resolve().parents[2]

class Pilot(unittest.TestCase):
 def test_workflow_names(self):
  for f in ('aldi','mercadona'):
   text=(ROOT/f'.github/workflows/{f}-daily-capture.yml').read_text()
   self.assertNotIn(r'\${{ github.run_id }}',text)
 def test_mercadona_keeps_price_instructions(self):
  with tempfile.TemporaryDirectory() as d:
   out=pathlib.Path(d)/'price.csv'
   capture.write_price_csv(out,[{'name':'Detergent','category_names':['Neteja'],'price_instructions':{'is_pack':True}}])
   with out.open(encoding='utf-8-sig',newline='') as stream:
    row=next(csv.DictReader(stream))
   self.assertEqual(json.loads(row['price_instructions']),{'is_pack':True})
 def test_esclat_returns_number_with_conditions(self):
  for name in ('MOUSSEL Gel de dutxa Classique','MOUSSEL Gel de baño surtido'):
   r=cards.select_flyer(cards.PRODUCTS[0],[dict(name=name,price_eur=3.59,size='900 ml',store='Bonpreu y Esclat',
       availability='verified_nearby',conditions='3x2',valid_from='2026-12-11',valid_until='2026-12-28',
       url='https://quecomprar.org/bonpreu/#p24-2')],dt.date(2026,12,14))
   self.assertEqual(bool(r), 'Classique' in name)
   if r: self.assertEqual((r[0]['price'],r[0]['conditions']),(3.59,'3x2'))
 def test_refill_requires_size_and_form(self):
  p=cards.PRODUCTS[1]
  self.assertTrue(cards.matches(p,'SANYTOL recarga multiusos eucalipto 750 ml',''))
  for name in ('SANYTOL pistola multiusos 750 ml','SANYTOL recarga multiusos 500 ml','SANYTOL recarga multiusos 2x750 ml','SANYTOL recarga multiusos manzana 750 ml'):
   self.assertFalse(cards.matches(p,name,''))
 def test_no_invented_doses_for_clas(self):
  self.assertTrue(cards.matches(cards.PRODUCTS[4],'Pastillas lavavajillas CLAS Bosque Verde','1 paquete'))
  self.assertNotIn('amount',cards.PRODUCTS[4])
 def test_official_duplicate_conflict_is_not_ranked(self):
  rows=[dict(name='Sanytol recarga multiusos eucalipto 750 ml',price_eur=val,source_url='https://www.aldi.es/productos/listado.html') for val in (2.49,3.49)]
  self.assertEqual(cards.select_catalog(cards.PRODUCTS[1],rows,'aldi'),[])
