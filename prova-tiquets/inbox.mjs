const maxBytes = 5 * 1024 * 1024;
const prefix = new TextEncoder().encode('%PDF-');
const money = String.raw`(\d{1,5}[,.]\d{2})`;
const linePattern = new RegExp(String.raw`^(\d{1,3})\s+(.+?)\s+` + money + String.raw`\s*€?$`);
const totalPattern = new RegExp(String.raw`^TOTAL(?:\s+A\s+PAGAR)?\s*[:=]?\s*` + money + String.raw`\s*€?$`, 'i');
export const emptyInbox = () => ({receipts: [], stock: {}});
const fold = s => s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toUpperCase();
const cents = s => Number(s.replace(/[,.]/g,''));

function parse(text) {
  const lines = text.split(/\r?\n/).map(x=>x.trim().replace(/\s+/g,' ')).filter(Boolean);
  const warnings = [];
  const store = lines.slice(0,6).some(l=>/^MERCADONA\b/i.test(l)) ? 'Mercadona' : null;
  const stamp = lines.slice(0,8).join(' ').match(/\b(\d{2})[/-](\d{2})[/-](20\d{2})\b/);
  const candidate = stamp ? [stamp[3],stamp[2],stamp[1]].join('-') : null;
  const ts = candidate ? new Date(candidate) : null;
  const date = ts && Number.isFinite(ts.getTime()) && ts.toISOString().slice(0,10) === candidate ? candidate : null;
  const marker = lines.findIndex(l=>/^TIQUET\s*:/i.test(l));
  const operation = lines[marker]?.match(/^TIQUET\s*:\s*([A-Z0-9-]{4,32})$/i)?.[1]?.toUpperCase() ?? null;
  const totals = lines.map(fold).map(l=>l.match(totalPattern)).filter(Boolean);
  const totalCents = totals.length === 1 ? cents(totals[0][1]) : null;
  const boundary = lines.findIndex(l=>totalPattern.test(fold(l)));
  const rows = [];
  if(!store) warnings.push('Botiga no identificada.');
  if(!date || !operation) warnings.push('Data o número de tiquet no identificat.');
  if(totalCents === null) warnings.push('Total del tiquet absent o ambigu.');
  if(marker >= 0 && boundary > marker) {
    for(const l of lines.slice(marker+1,boundary)) {
      const row = l.match(linePattern);
      if(!row || +row[1]<1 || /^\d/.test(row[2])) {
        warnings.push('Hi ha una línia d’article que no es pot llegir amb fiabilitat.');
        continue;
      }
      rows.push({qty:+row[1],name:row[2],cents:cents(row[3])});
    }
  }
  if(!rows.length) warnings.push('No s’han pogut llegir articles.');
  const sum = rows.reduce((acc,row)=>acc+row.cents,0);
  if(totalCents !== null && sum !== totalCents) warnings.push('Els imports dels articles no sumen el total.');
  return {store,date,operation,totalCents,rows,warnings,status:warnings.length?'review':'pending'};
}

export async function importPdf(inbox, bytes, extractText) {
  if(!(bytes instanceof Uint8Array) || bytes.length > maxBytes || !prefix.every((b,i)=>bytes[i]===b)) throw new Error('Cal un PDF vàlid de fins a 5 MB.');
  const digest = await crypto.subtle.digest('SHA-256',bytes);
  const id = Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
  const exact = inbox.receipts.find(x=>x.id===id);
  if(exact) return {inbox,detail:exact,duplicate:true};
  const detail = {...parse(await extractText(bytes)),id};
  const same = detail.store && detail.date && detail.operation && inbox.receipts.find(x=>
    x.store===detail.store && x.date===detail.date && x.operation===detail.operation);
  if(same) {
    const signature = x=>JSON.stringify([x.totalCents,x.rows.map(r=>[fold(r.name),r.qty,r.cents]),x.warnings]);
    return {inbox,detail:same,duplicate:signature(same)===signature(detail),conflict:signature(same)!==signature(detail)};
  }
  return {inbox:{...inbox,receipts:[...inbox.receipts,detail]},detail,duplicate:false};
}

export function confirmReceipt(inbox,id) {
  const receipt = inbox.receipts.find(x=>x.id===id);
  if(receipt?.status!=='pending') throw new Error('El tiquet no està pendent de confirmació.');
  const stock = {...inbox.stock};
  for(const row of receipt.rows) Object.defineProperty(stock,row.name,{
    value:(Object.hasOwn(stock,row.name)?stock[row.name]:0)+row.qty,enumerable:true,writable:true,configurable:true
  });
  return {stock,receipts:inbox.receipts.map(x=>x.id===id?{...x,status:'confirmed'}:x)};
}
