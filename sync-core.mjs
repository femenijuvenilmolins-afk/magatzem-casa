const limit=700000;
const array=v=>Array.isArray(v);
const qty=v=>Number.isSafeInteger(v)&&v>=0;
const normal=v=>String(v??'').normalize('NFKC').trim().toLowerCase().replace(/\s+/gu,' ');
export function backupState(d){
  if(!d||d.schema!==1||!array(d.items)||!array(d.history)||!array(d.movements)||(d.receiptIds!==undefined&&(!array(d.receiptIds)||d.receiptIds.some(x=>typeof x!=='string'))))throw Error('sync-invalid-state');
  if(d.items.some(x=>!x||typeof x.id!=='string'||!x.id||typeof x.name!=='string'||!x.name||![x.stock,x.inUse,x.min].every(qty))||new Set(d.items.map(x=>x.id)).size!==d.items.length)throw Error('sync-invalid-items');
  if(d.history.some(x=>!x||typeof x.name!=='string'||!Number.isFinite(x.qty)||x.qty<=0)||d.movements.some(x=>!x||typeof x.id!=='string'))throw Error('sync-invalid-history');
  const data=JSON.stringify(d);
  if(new TextEncoder().encode(data).length>limit)throw Error('sync-too-large');
  return data;
}
export function parseState(payload){if(typeof payload!=='string')throw Error('sync-invalid-state');const d=JSON.parse(payload);backupState(d);return d;}
export function seedState(data){return {rev:1,payload:backupState(data)};}
export function nextRevision(server,expected,data){
  if(!server||!Number.isSafeInteger(server.rev)||server.rev!==expected)throw Error('sync-conflict');
  return {rev:expected+1,payload:backupState(data)};
}
export function receiptKey(date,shop,rows){
 const contents=rows.map(r=>JSON.stringify([normal(r.productId||r.name),r.qty,Math.round(r.total*100)])).sort();
 return 'receipt:'+JSON.stringify([date,normal(shop),contents]);
}
