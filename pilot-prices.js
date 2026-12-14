(() => {
  'use strict';
  const sources = [
    ['esclat','Bonpreu / Esclat · fullets',['quecomprar.org']],
    ['mercadona','Mercadona · en línia, zona 08620',['tienda.mercadona.es']],
    ['aldi','ALDI · web',['aldi.es','www.aldi.es']],
  ];
  const currency = new Intl.NumberFormat('ca-ES',{style:'currency',currency:'EUR'});
  const fmtDate = new Intl.DateTimeFormat('ca-ES',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Europe/Madrid'});
  const day = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const h = (tag,text,klass) => {
    const node=document.createElement(tag);
    if(text) node.textContent=text;
    if(klass) node.className=klass;
    return node;
  };
  function appendQuote(parent, quote, src, divisor, unit) {
    if(typeof quote.price!=='number'||!Number.isFinite(quote.price)||quote.price<=0) return false;
    let url;
    try {url=new URL(quote.url)} catch {return false}
    if(url.protocol!=='https:'||!src[2].includes(url.hostname)||url.username||url.password||url.port) return false;
    const p=h('p',null,'pilot-price');
    p.append(h('strong',currency.format(quote.price)));
    p.append(document.createTextNode(' · '+currency.format(quote.price/divisor)+'/'+unit));
    parent.append(p,h('p',quote.name,'pilot-meta'));
    if(quote.conditions) parent.append(h('p',quote.conditions,'pilot-conditions'));
    if(quote.valid_until) parent.append(h('p','Vàlid fins al '+quote.valid_until,'pilot-meta'));
    if(src[0]==='mercadona'&&quote.price_instructions?.is_pack) parent.append(h('p','Comprova el contingut del pack a la fitxa.','pilot-conditions'));
    const a=h('a',src[0]==='esclat'?'Veure el fullet · Qué Comprar':'Veure la font');a.href=url.href;
    a.target='_blank';a.rel='noopener noreferrer';
    parent.append(a);
    return true;
  }
  async function snapshot(src) {
    try {
      const root = location.hostname === 'femenijuvenilmolins-afk.github.io'
        ? 'https://raw.githubusercontent.com/femenijuvenilmolins-afk/magatzem-casa/main/data/pilot/'
        : './data/pilot/';
      const r=await fetch(root+src[0]+'.json',{cache:'no-store',credentials:'omit',
        signal:AbortSignal.timeout(8000)});
      if(!r.ok) return null;
      const d=await r.json();
      return d.schema===1&&d.retailer===src[0]&&typeof d.checked_at==='string'&&Array.isArray(d.products)?d:null;
    } catch {return null}
  }
  function render(mount, snaps, products) {
    mount.replaceChildren();
    for(const {id,name:title,amount:divisor=1,unit} of products) {
      const box=h('article',null,'panel pilot-card');
      box.append(h('h3',title));
      for(const src of sources) {
        const part=h('div',null,'pilot-source');
        part.append(h('h4',src[1]));
        box.append(part);
        const d=snaps[src[0]];
        if(!d) {
          part.append(h('p','Sense dada · encara no hi ha captura disponible.','pilot-meta'));
          continue;
        }
        const stamp=Date.parse(d.checked_at);
        if(!Number.isFinite(stamp)||stamp>Date.now()+60000||Date.now()-stamp>36*3600000) {
          part.append(h('p','Sense dada vigent · l’última captura no és prou recent.','pilot-meta'));
          continue;
        }
        const row=d.products.find(p=>p.id===id);
        part.append(h('p','Consulta: '+fmtDate.format(stamp),'pilot-meta'));
        let rendered=0;
        for(const quote of Array.isArray(row?.quotes)?row.quotes:[]) {
          if(src[0]==='esclat'&&(!quote.valid_until||quote.valid_until<day())) continue;
          if(appendQuote(part,quote,src,divisor,unit)) rendered++;
        }
        if(!rendered) part.append(h('p','Sense dada · no s’ha verificat un preu per a aquest format.','pilot-meta'));
      }
      mount.append(box);
    }
  }
  const mount=document.getElementById('pilot-results');
  if(!mount) return;
  let loaded=false;
  async function refresh() {
    mount.setAttribute('aria-busy','true');
    try {
      const [catalog, sourcesData] = await Promise.all([
        fetch('./pilot-products.json',{signal:AbortSignal.timeout(8000)}).then(r=>{if(!r.ok) throw Error();return r.json()}),
        Promise.all(sources.map(async src=>[src[0],await snapshot(src)])),
      ]);
      if(!Array.isArray(catalog)||!catalog.length) throw Error();
      render(mount,Object.fromEntries(sourcesData),catalog);
    } catch {
      mount.replaceChildren(h('p','No s’ha pogut obrir el catàleg. Torna-ho a provar.','pilot-meta'));
    }
    mount.setAttribute('aria-busy','false');
    loaded=true;
  }
  document.querySelector('[data-tab="preus-pilot"]').addEventListener('click',()=>{if(!loaded) refresh()});
  document.getElementById('pilot-refresh').addEventListener('click',refresh);
})();
