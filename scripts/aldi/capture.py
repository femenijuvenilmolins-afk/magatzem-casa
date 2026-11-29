#!/usr/bin/env python3
"""Collect publicly displayed ALDI Spain product prices from official pages only."""
from __future__ import annotations
import csv, datetime as dt, json, os, re, sys, time
from collections import deque
from pathlib import Path
from urllib.parse import urljoin, urlparse
import xml.etree.ElementTree as ET
import requests
from bs4 import BeautifulSoup

BASE="https://www.aldi.es"
SEEDS=[BASE+"/productos.html",BASE+"/ofertas.html",BASE+"/productos/marcas.html"]
OUT=Path("data/aldi")
MAX_PAGES=int(os.getenv("ALDI_MAX_PAGES","250"))
DELAY=float(os.getenv("ALDI_DELAY_SECONDS","0.7"))
S=requests.Session()
S.headers.update({"User-Agent":"MERCHIS-Magatzem-PriceResearch/1.0 (+https://github.com/femenijuvenilmolins-afk/magatzem-casa)","Accept-Language":"es-ES,es;q=0.9,ca;q=0.8"})
PRICE=re.compile(r"(?<!\\d)(\\d{1,4})[,.](\\d{2})\\s*(?:€|EUR)?")
FORMAT=re.compile(r"\\b\\d+(?:[,.]\\d+)?\\s?(?:kg|g|mg|l|ml|cl|unidades?|uds?)(?:\\b|$)",re.I)

def fetch(url):
    r=S.get(url,timeout=25); r.raise_for_status(); return r

def norm(url):
    p=urlparse(url); return p._replace(query="",fragment="").geturl().rstrip("/")

def walk_jsonld(x):
    if isinstance(x,list):
        for v in x: yield from walk_jsonld(v)
    elif isinstance(x,dict):
        t=x.get("@type",[]); t=[t] if isinstance(t,str) else t
        if any(str(v).lower()=="product" for v in t): yield x
        for v in x.values():
            if isinstance(v,(dict,list)): yield from walk_jsonld(v)

def offer_price(offers):
    if isinstance(offers,list): offers=offers[0] if offers else {}
    if not isinstance(offers,dict): return None
    value=offers.get("price",offers.get("lowPrice"))
    try: return round(float(str(value).replace(",",".")),2) if value is not None else None
    except ValueError: return None

def add(out,rec):
    name=re.sub(r"\\s+"," ",str(rec.get("name") or "")).strip()
    price=rec.get("price_eur")
    if not name or price is None or price<=0: return
    key=(str(rec.get("source_url","")),name.casefold(),price)
    out[key]={"retailer":"ALDI","product_id":rec.get("product_id"),"name":name,"brand":rec.get("brand"),
      "format":rec.get("format"),"price_eur":price,"unit_price_text":rec.get("unit_price_text"),
      "previous_price_eur":rec.get("previous_price_eur"),"promotion_text":rec.get("promotion_text"),
      "category_url":rec.get("category_url"),"source_url":rec.get("source_url"),"captured_at":rec.get("captured_at")}

def extract(soup,url,stamp,out):
    for tag in soup.select('script[type="application/ld+json"]'):
        try: data=json.loads(tag.string or tag.get_text())
        except (json.JSONDecodeError,TypeError): continue
        for p in walk_jsonld(data):
            brand=p.get("brand"); brand=brand.get("name") if isinstance(brand,dict) else brand
            add(out,{"product_id":p.get("sku") or p.get("productID") or p.get("gtin13"),"name":p.get("name"),
              "brand":brand,"format":p.get("size") or p.get("weight"),"price_eur":offer_price(p.get("offers")),
              "source_url":p.get("url") or url,"category_url":url,"captured_at":stamp})
    selectors=["[class*='product-card']","[class*='productCard']","[class*='product-item']",
      "[class*='product-tile']","[class*='article-card']","[data-product-id]","article","li"]
    seen=set()
    for selector in selectors:
        for card in soup.select(selector):
            if id(card) in seen: continue
            seen.add(id(card))
            text=re.sub(r"\\s+"," ",card.get_text(" ",strip=True))
            prices=PRICE.findall(text)
            if not prices: continue
            heading=card.select_one("h1,h2,h3,h4,[class*='title'],[class*='name']")
            if not heading: continue
            name=heading.get_text(" ",strip=True)
            if not name or len(name)>180: continue
            fmt=FORMAT.search(text); unit=re.search(r"(?:kg|l)\\s*=\\s*([0-9]+[,.][0-9]{2})",text,re.I)
            brand=card.select_one("[class*='brand']")
            add(out,{"product_id":card.get("data-product-id") or card.get("data-id"),"name":name,
              "brand":brand.get_text(" ",strip=True) if brand else None,"format":fmt.group(0) if fmt else None,
              "price_eur":float(prices[0][0]+"."+prices[0][1]),
              "unit_price_text":unit.group(1).replace(",",".") if unit else None,
              "source_url":url,"category_url":url,"captured_at":stamp})

def sitemaps():
    found=[]
    try: urls=re.findall(r"(?im)^Sitemap:\\s*(\\S+)",fetch(BASE+"/robots.txt").text)
    except requests.RequestException as e:
        print("WARN robots.txt:",e,file=sys.stderr); urls=[]
    for sm in list(dict.fromkeys(urls+[BASE+"/sitemap.xml"])):
        try:
            root=ET.fromstring(fetch(sm).content)
            found.extend(n.text.strip() for n in root.iter() if n.tag.endswith("loc") and n.text)
        except (requests.RequestException,ET.ParseError) as e: print("WARN sitemap",sm,e,file=sys.stderr)
    return found

def main():
    stamp=dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    day=dt.datetime.now(dt.timezone.utc).date().isoformat()
    q=deque(SEEDS); q.extend(u for u in sitemaps() if urlparse(u).netloc.endswith("aldi.es") and "/productos/" in u)
    visited=set(); records={}; errors=[]
    while q and len(visited)<MAX_PAGES:
        url=norm(q.popleft())
        if url in visited or urlparse(url).netloc not in ("www.aldi.es","aldi.es"): continue
        visited.add(url)
        try:
            response=fetch(url); soup=BeautifulSoup(response.text,"html.parser")
            extract(soup,url,stamp,records)
            for a in soup.select("a[href]"):
                target=norm(urljoin(url,a.get("href",""))); parsed=urlparse(target)
                if parsed.scheme in ("http","https") and parsed.netloc in ("www.aldi.es","aldi.es") and parsed.path.lower().startswith("/productos/") and target not in visited:
                    q.append(target)
            print(f"OK {response.status_code} {url} records={len(records)}")
        except requests.RequestException as e:
            errors.append({"url":url,"error":str(e)}); print("ERROR",url,e,file=sys.stderr)
        time.sleep(DELAY)
    rows=sorted(records.values(),key=lambda x:(x["name"].casefold(),x["source_url"] or ""))
    OUT.mkdir(parents=True,exist_ok=True)
    payload={"retailer":"ALDI","captured_at":stamp,"capture_date_utc":day,
      "source_scope":"public pages on aldi.es only",
      "coverage_note":"ALDI Spain has no online shop. This is the set of product records with parseable public prices found on crawled official pages; it is not guaranteed to be the complete in-store assortment.",
      "pages_visited":len(visited),"products_with_prices":len(rows),"errors":errors,"products":rows}
    (OUT/"latest.json").write_text(json.dumps(payload,ensure_ascii=False,indent=2),encoding="utf-8")
    snap=OUT/"snapshots"/(day+".json"); snap.parent.mkdir(parents=True,exist_ok=True)
    snap.write_text(json.dumps(payload,ensure_ascii=False,indent=2),encoding="utf-8")
    if rows:
        with (OUT/"latest.csv").open("w",newline="",encoding="utf-8-sig") as f:
            w=csv.DictWriter(f,fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)
    summary={"capture_date_utc":day,"pages_visited":len(visited),"products_with_prices":len(rows),"errors":len(errors),"snapshot":str(snap)}
    (OUT/"summary.json").write_text(json.dumps(summary,indent=2),encoding="utf-8")
    print("SUMMARY",json.dumps(summary))
    if not rows: raise SystemExit("No product prices extracted; inspect ALDI page markup before accepting this run.")

if __name__=="__main__": main()
