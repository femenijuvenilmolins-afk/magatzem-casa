#!/usr/bin/env python3
"""Daily Mercadona catalog and price snapshot from the non-official store API."""
from __future__ import annotations
import csv, datetime as dt, json, os, sys, time
from pathlib import Path
from typing import Any
import requests

BASE=os.getenv("MERCADONA_API_BASE","https://tienda.mercadona.es/api").rstrip("/")
POSTAL_CODE=os.getenv("MERCADONA_POSTAL_CODE","08620")
OUT=Path("data/mercadona")
DELAY=float(os.getenv("MERCADONA_DELAY_SECONDS","1.5"))
MAX_PRODUCTS=int(os.getenv("MERCADONA_MAX_PRODUCTS","0"))
S=requests.Session()
S.headers.update({"User-Agent":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/122.0.0.0 Safari/537.36","Accept":"application/json","Accept-Language":"es-ES,es;q=0.9","x-version":"v8451"})

class Blocked(RuntimeError): pass

def request_json(path: str, params=None, method="GET", payload=None):
    url=f"{BASE}/{path.lstrip('/')}"
    for attempt in range(1,4):
        try: response=S.request(method,url,params=params,json=payload,timeout=30)
        except requests.RequestException:
            if attempt==3: raise
            time.sleep(min(30,2**attempt)); continue
        if response.status_code in (403,429):
            raise Blocked(f"HTTP {response.status_code} at {response.url}; stopping without retry")
        if response.status_code>=500 and attempt<3:
            time.sleep(min(30,2**attempt)); continue
        response.raise_for_status()
        try: return response.json(),response.headers
        except ValueError as exc: raise RuntimeError(f"Non-JSON response from {response.url}") from exc
    raise RuntimeError(f"Could not fetch {url}")

def set_postal_code():
    try:
        _,headers=request_json("postal-codes/actions/change-pc/",method="PUT",payload={"new_postal_code":POSTAL_CODE})
        wh=headers.get("x-customer-wh")
        returned_pc=headers.get("x-customer-pc",POSTAL_CODE)
        if returned_pc!=POSTAL_CODE: raise RuntimeError(f"API returned postal code {returned_pc}, expected {POSTAL_CODE}")
        if not wh: raise RuntimeError("No x-customer-wh returned")
        return wh
    except Blocked: raise
    except Exception as exc: raise RuntimeError(f"Could not resolve warehouse for CP {POSTAL_CODE}: {exc}") from exc

def walk(node: Any):
    if isinstance(node,dict):
        yield node
        for value in node.values():
            if isinstance(value,(dict,list)): yield from walk(value)
    elif isinstance(node,list):
        for value in node: yield from walk(value)

def category_ids(root):
    results=root.get("results")
    if not isinstance(results,list) or not results: raise ValueError("Categories response has no results[]")
    ids=set()
    for top in results:
        for cat in top.get("categories",[]) if isinstance(top,dict) else []:
            if isinstance(cat,dict) and isinstance(cat.get("id"),int): ids.add(cat["id"])
    if not ids: raise ValueError("No second-level category IDs found")
    return sorted(ids)

def product_ids(payload):
    found=set()
    for node in walk(payload):
        products=node.get("products")
        if isinstance(products,list):
            for item in products:
                if isinstance(item,dict) and item.get("id") is not None: found.add(str(item["id"]))
    return found

def as_float(value):
    if value is None: return None
    try: return round(float(str(value).replace(",",".").replace("€","").strip()),4)
    except (ValueError,TypeError): return None

def normalize(product, category_names, captured_at, warehouse):
    instructions=product.get("price_instructions") or {}
    if not isinstance(instructions,dict): instructions={}
    price=as_float(instructions.get("bulk_price"))
    if price is None: price=as_float(product.get("price"))
    display=product.get("display_name") or product.get("name")
    return {"retailer":"Mercadona","product_id":str(product.get("id","")),"name":display,
      "brand":product.get("brand"),"pack_size":instructions.get("unit_size") or instructions.get("reference_format"),
      "price_eur":price,"unit_price_eur":as_float(instructions.get("unit_price")),
      "unit_reference":instructions.get("reference_format"),"price_instructions":instructions,
      "category_names":category_names,"warehouse":warehouse,"postal_code":POSTAL_CODE,"captured_at":captured_at}

def write_price_csv(path, products):
    fields = ("retailer", "product_id", "name", "brand", "pack_size", "price_eur",
              "unit_price_eur", "unit_reference", "price_instructions", "category_names",
              "postal_code", "warehouse", "captured_at")
    with path.open("w", newline="", encoding="utf-8-sig") as file:
        writer = csv.DictWriter(file, fieldnames=fields)
        writer.writeheader()
        for row in products:
            writer.writerow({**row,
                "category_names": " | ".join(row["category_names"]),
                "price_instructions": json.dumps(row.get("price_instructions", {}), ensure_ascii=False, sort_keys=True),
            })

def main():
    stamp=dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    day=dt.datetime.now(dt.timezone.utc).date().isoformat()
    OUT.mkdir(parents=True,exist_ok=True)
    warehouse=set_postal_code()
    params={"wh":warehouse,"lang":"es"}
    categories,_=request_json("categories/",params=params)
    ids=category_ids(categories)
    all_ids=set(); id_categories={}
    for cid in ids:
        payload,_=request_json(f"categories/{cid}/",params=params)
        names=[str(x.get("name") or x.get("display_name") or "") for x in walk(payload) if x.get("id")==cid]
        names=[x for x in names if x]
        for pid in product_ids(payload):
            all_ids.add(pid); id_categories.setdefault(pid,set()).update(names or [str(cid)])
        time.sleep(DELAY)
    pids=sorted(all_ids,key=lambda x:(not x.isdigit(),int(x) if x.isdigit() else x))
    if MAX_PRODUCTS: pids=pids[:MAX_PRODUCTS]
    if not pids: raise ValueError("No product IDs found; refusing empty catalog")
    products=[]; failures=[]
    raw_dir=OUT/"raw"/"products"; raw_dir.mkdir(parents=True,exist_ok=True)
    for index,pid in enumerate(pids,1):
        try:
            product,_=request_json(f"products/{pid}/",params=params)
            if not isinstance(product,dict) or str(product.get("id"))!=pid: raise ValueError(f"Unexpected product payload {pid}")
            products.append(normalize(product,sorted(id_categories.get(pid,set())),stamp,warehouse))
            (raw_dir/f"{pid}.json").write_text(json.dumps(product,ensure_ascii=False,indent=2),encoding="utf-8")
        except Blocked: raise
        except Exception as exc: failures.append({"product_id":pid,"error":str(exc)})
        if index%50==0 or index==len(pids): print(f"Products processed: {index}/{len(pids)}; valid={len(products)}; errors={len(failures)}",flush=True)
        time.sleep(DELAY)
    priced=[p for p in products if p["price_eur"] is not None]
    if not priced: raise ValueError("No products with parseable price; refusing empty price catalog")
    payload={"retailer":"Mercadona","captured_at":stamp,"capture_date_utc":day,"postal_code":POSTAL_CODE,
      "warehouse":warehouse,"source":"Mercadona online store internal undocumented API",
      "source_scope":"All second-level categories returned for selected warehouse; products individually fetched",
      "coverage":{"categories":len(ids),"product_ids":len(pids),"products_fetched":len(products),"products_with_prices":len(priced),"product_errors":len(failures)},
      "products":products,"errors":failures,"category_tree":categories}
    (OUT/"latest.json").write_text(json.dumps(payload,ensure_ascii=False,indent=2),encoding="utf-8")
    (OUT/"raw"/"categories.json").write_text(json.dumps(categories,ensure_ascii=False,indent=2),encoding="utf-8")
    snap=OUT/"snapshots"/f"{day}.json"; snap.parent.mkdir(parents=True,exist_ok=True)
    snap.write_text(json.dumps(payload,ensure_ascii=False,indent=2),encoding="utf-8")
    write_price_csv(OUT/"latest.csv",priced)
    summary={"date":day,"postal_code":POSTAL_CODE,"warehouse":warehouse,**payload["coverage"],"snapshot":str(snap)}
    (OUT/"summary.json").write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding="utf-8")
    print("SUMMARY "+json.dumps(summary,ensure_ascii=False))
    if failures: print(f"WARNING: {len(failures)} product detail requests failed",file=sys.stderr)

if __name__=="__main__": main()
