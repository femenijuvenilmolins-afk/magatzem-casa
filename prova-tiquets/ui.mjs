import {demoPdf} from './fixture.mjs';
import {emptyInbox,importPdf,confirmReceipt} from './inbox.mjs';
import {readPdfText} from './pdf-reader.mjs';
const $ = id=>document.getElementById(id);
const key = 'magatzem-pilot-local-tiquets-v1';
const currency = new Intl.NumberFormat('ca-ES',{style:'currency',currency:'EUR'});
const text = (tag,value)=>Object.assign(document.createElement(tag),{textContent:value});
const message = value=>{ $('status').textContent=value; };
let inbox;
try {const saved=JSON.parse(localStorage.getItem(key)); inbox=Array.isArray(saved?.receipts)&&saved?.stock?saved:emptyInbox();}
catch {inbox=emptyInbox();}
function persist(next){
  localStorage.setItem(key,JSON.stringify(next)); inbox=next; render();
}
function render(){
  const target=$('items'); target.replaceChildren();
  if(!inbox.receipts.length) target.append(text('p','Encara no has rebut cap tiquet de prova.'));
  const labels={review:'Cal revisar',pending:'Pendent de confirmar',confirmed:'Confirmat en prova'};
  for(const entry of inbox.receipts){
    const card=document.createElement('article');
    const title=(entry.store||'Botiga no identificada')+' · '+(entry.date||'Sense data')+' · '+labels[entry.status];
    card.append(text('h3',title));
    const list=document.createElement('ul');
    for(const row of entry.rows) list.append(text('li',row.qty+' × '+row.name+' · '+currency.format(row.cents/100)));
    card.append(list,text('p',entry.totalCents===null?'Total no llegit':'Total del tiquet: '+currency.format(entry.totalCents/100)));
    for(const warning of entry.warnings) card.append(text('p',warning));
    if(entry.status==='pending'){
      const button=text('button','Confirmar compra de prova');
      button.type='button';
      button.onclick=()=>{try{persist(confirmReceipt(inbox,entry.id));message('Confirmat: només ha canviat l’estoc de prova.');}catch(e){message(e.message);}};
      card.append(button);
    }
    target.append(card);
  }
  const stock=$('stock'); stock.replaceChildren();
  if(!Object.keys(inbox.stock).length) stock.append(text('p','0 unitats afegides.'));
  for(const [name,qty] of Object.entries(inbox.stock)) stock.append(text('p',qty+' × '+name));
}
let busy=false;
async function receive(bytes){
  if(busy) return;
  busy=true;
  const inputs=['sample','bad','pdf','reset'].map($);
  for(const field of inputs) field.disabled=true;
  message('Llegint el PDF de prova…');
  try{
    if(!window.pdfjsLib) throw new Error('No s’ha pogut carregar el lector PDF. Torna a provar-ho amb connexió.');
    const pdfjs=window.pdfjsLib;
    pdfjs.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
    const result=await importPdf(inbox,bytes,async data=>{
      const content=await readPdfText(pdfjs,data);
      if(!content.startsWith('MERCADONA - DOCUMENT FICTICI')) throw new Error('Aquest pilot només accepta els tiquets ficticis de prova.');
      return content;
    });
    if(result.conflict) message('No s’ha afegit: el mateix tiquet té un contingut diferent.');
    else if(result.duplicate) message('Tiquet repetit: no s’ha afegit un segon cop.');
    else{
      persist(result.inbox);
      message(result.detail.status==='review'?'Tiquet rebut: cal revisar-lo. Estoc intacte.':'Tiquet pendent de confirmar. Estoc intacte.');
    }
  }catch(e){message(e.message||'No s’ha pogut llegir el PDF.');}
  finally{for(const field of inputs) field.disabled=false;busy=false;}
}
$('sample').onclick=()=>receive(demoPdf());
$('bad').onclick=()=>receive(demoPdf({ticket:'PROVA-0002',total:'5,68'}));
$('pdf').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file || busy) return;
  if(file.size>5*1024*1024){message('El PDF supera els 5 MB.');return;}
  try{await receive(new Uint8Array(await file.arrayBuffer()));}catch{message('No s’ha pogut obrir el PDF.');}
};
$('reset').onclick=()=>{try{persist(emptyInbox());message('Prova reiniciada.');}catch(e){message(e.message);}};
render();
