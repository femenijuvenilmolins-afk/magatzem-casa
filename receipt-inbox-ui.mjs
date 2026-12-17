import {restorePdf} from './receipt-intake.mjs';
export function mountReceiptInbox({panel,subscribe,acceptForReview,readForReview,isRegistered=()=>false}) {
  const box=document.createElement('div'); box.className='panel';
  const heading=document.createElement('h2'); heading.textContent='Tiquets pendents'; box.append(heading);
  const status=document.createElement('p'); status.className='tip'; status.setAttribute('role','status');
  status.textContent='Comprovant els enviaments…'; box.append(status);
  const list=document.createElement('ul'); box.append(list); panel.prepend(box);
  const pending=new Map();
  let live=true,running=false;
  async function prepareNext(){
    if(!live||running||!readForReview)return;
    running=true;
    try{
      while(live){
        const job=Array.from(pending.values()).find(j=>j.state==='waiting');
        if(!job)break;
        const {entry,detail,open}=job;
        if(isRegistered(entry.id)){
          job.state='registered';detail.textContent='Ja registrat';open.disabled=true;continue;
        }
        job.state='reading';detail.textContent='Llegint el PDF…';open.disabled=true;
        const current=()=>live&&pending.get(entry.id)===job;
        try{
          const bytes=await restorePdf(entry);
          if(!current())continue;
          const draft=await readForReview(new File([bytes],entry.name,{type:'application/pdf'}),current);
          if(!current())continue;
          job.draft=draft;
          const count=draft?.rows?.length??0;
          detail.textContent=count===1?'1 article detectat':count?count+' articles detectats':'Cap article detectat';
          if(count)open.textContent='Revisa els articles';
        }catch{if(current())detail.textContent='No s’ha pogut llegir el PDF automàticament.';}
        finally{
          if(current()){job.state='finished';open.disabled=false;}
        }
      }
    }finally{running=false;}
  }
  const unsubscribe=subscribe(rows=>{
    if(!live)return;
    const ids=new Set(rows.map(entry=>entry.id));
    for(const id of pending.keys())if(!ids.has(id))pending.delete(id);
    status.textContent=rows.length?(readForReview?'El Magatzem llegeix els PDFs. L’estoc només canvia quan confirmes.':'Rebre un PDF no modifica l’estoc.'):'Encara no ha arribat cap PDF.';
    for(const entry of rows){
      if(pending.has(entry.id))continue;
      const line=document.createElement('li');
      const label=document.createElement('span'); label.textContent=String(entry.name??'tiquet.pdf'); line.append(label,' ');
      const open=document.createElement('button'); open.type='button'; open.className='action'; open.textContent='Revisa el PDF';
      const detail=document.createElement('span'); detail.setAttribute('aria-live','polite');
      const job={entry,line,open,detail,state:readForReview?'waiting':'manual'};
      if(readForReview){detail.textContent='Pendent de lectura';open.disabled=true;}
      pending.set(entry.id,job);
      open.addEventListener('click',async()=>{
        if(open.disabled||!live)return;
        if(isRegistered(entry.id)){detail.textContent='Ja registrat';open.disabled=true;return;}
        open.disabled=true;
        try{
          const bytes=await restorePdf(entry);
          if(!live||pending.get(entry.id)!==job)return;
          if(acceptForReview(new File([bytes],entry.name,{type:'application/pdf'}),job.draft,entry.id)===false)return;
          status.textContent='PDF preparat per revisar. No s’ha modificat l’estoc.';
        }catch{if(live)status.textContent='El PDF no s’ha pogut validar. No s’ha importat res.';}
        finally{open.disabled=false;}
      });
      line.append(detail,' ',open);
    }
    list.replaceChildren(...Array.from(pending.values(),j=>j.line));
    void prepareNext();
  },()=>{if(live)status.textContent='No s’ha pogut accedir a l’entrada privada.';});
  return ()=>{live=false;pending.clear();unsubscribe?.();box.remove();};
}
