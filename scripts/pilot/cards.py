"""Publish public price observations only. Never opens private app data."""
import argparse, datetime as dt, json, math, re, time, unicodedata
from pathlib import Path
from urllib.parse import quote, urlencode, urlsplit
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo
PRODUCTS=[
 dict(id='moussel',name='Moussel Classique · 900 ml',query='Moussel',words=('moussel','classique'),size=900,kind='ml',amount=.9,unit='L'),
 dict(id='sanytol',name='Sanytol eucaliptus · recàrrega 750 ml',query='Sanytol',words=('sanytol','multius','eucalipt'),size=750,kind='ml',amount=.75,unit='L'),
 dict(id='marsella',name='Detergent Marsella Bosque Verde · 50 rentades',query='detergente Marsella',words=('bosque verde','marsella','deterg'),size=50,kind='dosis',amount=50,unit='rentada'),
 dict(id='abrillantador',name='Abrillantador Bosque Verde · 750 ml',query='abrillantador lavavajillas',words=('bosque verde','abrillantador'),size=750,kind='ml',amount=.75,unit='L'),
 dict(id='clas',name='Rentavaixelles «CLAS» Mercadona · 1 paquet',query='pastillas lavavajillas',words=('clas','lavavajill'),unit='paquet'),
]
HOSTS={'aldi':('aldi.es','www.aldi.es'),'mercadona':('tienda.mercadona.es',),'esclat':('quecomprar.org',)}
def norm(value):
    return ''.join(c for c in unicodedata.normalize('NFKD',str(value or '').lower()) if not unicodedata.combining(c))
def money(value):
    if isinstance(value,bool): return None
    try: number=float(value)
    except (ValueError,TypeError): return None
    return round(number,2) if math.isfinite(number) and number>0 else None
def source_url(value,retailer):
    p=urlsplit(str(value or ''))
    return str(value) if p.scheme=='https' and p.netloc in HOSTS[retailer] else None
def matches(p,name,size):
    n=norm(name)
    if not all(word in n for word in p['words']): return False
    if p['id']=='clas':
        return bool(re.search(r'\bclas\b',n)) and not re.search(r'\d+\s*(pastill|dosis)|\b(pack|lote|tot en|todo en)\b',n)
    if p['id']=='sanytol':
        # Refill only: don't conflate a spray bottle or an explicitly different scent.
        if not re.search(r'recarg|recarreg|recanvi|recambio',n) or re.search(r'pistola|esprai|poma|manzana|lim[oó]n|llimona',n): return False
    s=n+' '+norm(size)
    if re.search(r'\d+\s*[x×]\s*\d|\b(pack|lote|lot)\b',s): return False
    if p['kind']=='ml':
        found={round(float(v.replace(',','.'))*(1000 if u in ('l','litro','litros') else 1)) for v,u in re.findall(r'(\d+(?:[,.]\d+)?)\s*(ml|litros?|l)\b',s)}
    else:
        found={int(v) for v in re.findall(r'(\d+)\s*(?:dosis|lavados|rentades)\b',s)}
    return found=={p['size']}
def select_catalog(p,rows,retailer):
    if p['id']=='clas' and retailer!='mercadona': return []
    found=[]
    for row in rows:
        name=row.get('name')
        identity=' '.join(str(x) for x in (name,row.get('brand')) if x)
        size=row.get('format') or row.get('pack_size')
        instruction=row.get('price_instructions') or {}
        if retailer=='mercadona' and isinstance(instruction,dict) and p.get('kind')=='ml':
            # Reference format accompanies unit_size on Mercadona's normalized rows.
            unit=norm(instruction.get('reference_format')).strip()
            count=instruction.get('unit_size')
            if isinstance(count,(int,float)) and not isinstance(count,bool) and unit in ('l','litro','litros','ml'):
                size=f'{count} {unit}'
        if isinstance(instruction,dict) and instruction.get('is_pack') is True: continue
        price=money(row.get('price_eur'))
        if price is None or not matches(p,identity,size): continue
        if retailer=='mercadona':
            pid=str(row.get('product_id',''))
            link='https://tienda.mercadona.es/product/'+pid if pid.isdigit() else None
        else: link=source_url(row.get('source_url'),retailer)
        if not link: continue
        # The retailer owns price conditions; never assume a multipack or delivery is included.
        found.append(dict(price=price,url=link,name=name,conditions=row.get('promotion_text') or '',
            price_instructions=row.get('price_instructions') or {}))
    if len({r['price'] for r in found})>1: return []
    if not found: return []
    return [found[0]]
def select_flyer(p,rows,today):
    if p['id']=='clas': return []
    result=[]
    for row in rows:
        if not ('bonpreu' in norm(row.get('store')) or 'esclat' in norm(row.get('store'))): continue
        if row.get('availability')!='verified_nearby': continue
        price=money(row.get('price_eur'))
        link=source_url(row.get('url'),'esclat')
        if price is None or not link or not matches(p,row.get('name'),row.get('size')): continue
        try:
            if not dt.date.fromisoformat(row.get('valid_from',''))<=today<=dt.date.fromisoformat(row.get('valid_until','')): continue
        except (ValueError,TypeError): continue
        result.append(dict(price=price,url=link,name=row.get('name'),conditions=row.get('conditions') or '',valid_until=row['valid_until']))
    return result[:4]
def load_flyer(query):
    url='https://quecomprar.org/api/v1/offers?'+urlencode({'query':query,'city':'Sant Boi de Llobregat','limit':10},quote_via=quote)
    # One request per query. No retries on a denial or quota error.
    request=Request(url,headers={'Accept':'application/json','User-Agent':'MagatzemCasaOfferFeasibility/0.1 (read-only)'})
    with urlopen(request,timeout=18) as response:
        payload=json.load(response)
    if not isinstance(payload.get('offers'),list): raise ValueError('format de resposta inesperat')
    return payload
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('retailer',choices=HOSTS)
    parser.add_argument('--out',type=Path)
    args=parser.parse_args()
    today=dt.datetime.now(ZoneInfo('Europe/Madrid')).date()
    stamp=dt.datetime.now(dt.timezone.utc).isoformat()
    key=args.retailer
    out=args.out or Path(f'data/pilot/{key}.json')
    src='Qué Comprar (fullets)' if key=='esclat' else ('ALDI (web)' if key=='aldi' else 'Mercadona (botiga en línia, zona 08620)')
    products=[]
    if key=='esclat':
        for p in PRODUCTS:
            if p['id']=='clas':
                products.append(dict(id=p['id'],status='sense_dada',quotes=[]))
                continue
            data=load_flyer(p['query'])
            quotes=select_flyer(p,data['offers'],today)
            products.append(dict(id=p['id'],status='oferta_fullet' if quotes else 'sense_dada',quotes=quotes,
                source_updated_at=data.get('updated_at')))
            time.sleep(.6)
    else:
        raw=json.loads(Path(f'data/{key}/latest.json').read_text())
        stamp=raw['captured_at']
        for p in PRODUCTS:
            quotes=select_catalog(p,raw['products'],key)
            products.append(dict(id=p['id'],status='preu_publicat' if quotes else 'sense_dada',quotes=quotes))
    out.parent.mkdir(parents=True,exist_ok=True)
    tmp=out.with_suffix('.tmp')
    tmp.write_text(json.dumps(dict(schema=1,retailer=key,source=src,checked_at=stamp,products=products),ensure_ascii=False,indent=2)+'\n')
    tmp.replace(out)
    print(f'{key}: {sum(bool(p["quotes"]) for p in products)}/{len(products)} productes amb preu identificat')
if __name__=='__main__': main()
