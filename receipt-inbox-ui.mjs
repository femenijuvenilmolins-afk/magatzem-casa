import {restorePdf} from './receipt-intake.mjs';
export function mountReceiptInbox({panel,subscribe,acceptForReview}) {
  const box=document.createElement('div'); box.className='panel';
  const heading=document.createElement('h2'); heading.textContent='Tiquets pendents'; box.append(heading);
  const status=document.createElement('p'); status.className='tip'; status.setAttribute('role','status');
  status.textContent='Comprovant els enviaments…'; box.append(status);
  const list=document.createElement('ul'); box.append(list); panel.prepend(box);
  let live=true;
  const unsubscribe=subscribe(rows=>{
    if(!live)return; list.replaceChildren();
    status.textContent=rows.length?'Rebre un PDF no modifica l’estoc.':'Encara no ha arribat cap PDF.';
    for(const entry of rows){
      const line=document.createElement('li');
      const label=document.createElement('span'); label.textContent=String(entry.name??'tiquet.pdf'); line.append(label,' ');
      const open=document.createElement('button'); open.type='button'; open.className='action'; open.textContent='Revisa el PDF';
      open.addEventListener('click',async()=>{
        open.disabled=true;
        try{
          const bytes=await restorePdf(entry);
          if(!live)return;
          if(acceptForReview(new File([bytes],entry.name,{type:'application/pdf'}))===false)return;
          status.textContent='PDF preparat per revisar. No s’ha modificat l’estoc.';
        }catch{if(live)status.textContent='El PDF no s’ha pogut validar. No s’ha importat res.';}
        finally{open.disabled=false;}
      });
      line.append(open); list.append(line);
    }
  },()=>{if(live)status.textContent='No s’ha pogut accedir a l’entrada privada.';});
  return ()=>{live=false;unsubscribe?.();box.remove();};
}
