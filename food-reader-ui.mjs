import {readFoodLabel} from './food-reader.mjs?v=20261214-lector1';

export function mountFoodReader(root,opts){
 root.innerHTML=`
 <details class="food-card" id="food-label-details">
   <summary>Llegir etiqueta o taula</summary>
   <div class="food-form">
    <p class="tip">Tria una foto només de la taula nutricional, o copia el text de la fitxa amb l’encapçalament de la columna «100 g» o «100 ml». El lector no busca productes per Internet ni desa res automàticament.</p>
    <label>Foto de l’etiqueta<input id="food-label-photo" type="file" accept="image/jpeg,image/png,image/webp,.jpeg,.jpg,.png,.webp"></label>
    <button class="action" id="food-label-scan" type="button">Llegir foto</button>
    <label>Text de la taula nutricional<textarea id="food-label-text" rows="5" maxlength="16000" autocomplete="off"></textarea></label>
    <button class="action" id="food-label-read" type="button">Llegir text</button>
    <p id="food-label-status" class="tip" role="status" aria-live="polite"></p>
    <div id="food-label-result" hidden>
      <dl id="food-label-values" class="food-totals"></dl>
      <p class="tip" id="food-label-warning"></p>
      <label class="food-label-check"><input id="food-label-confirm" type="checkbox">He comprovat la unitat i els valors amb l’etiqueta.</label>
      <button class="action" id="food-label-apply" type="button" disabled>Copiar els valors a la fitxa</button>
    </div>
   </div>
 </details>`;
 const $=id=>root.querySelector('#'+id);
 const el=(tag,txt)=>Object.assign(document.createElement(tag),{textContent:txt});
 const status=text=>{$('food-label-status').textContent=text;};
 const fmt=new Intl.NumberFormat('ca-ES',{maximumFractionDigits:4});
 let pending=null,origin='text',epoch=0,scanning=false;
 function resetResult(){
  pending=null;$('food-label-result').hidden=true;$('food-label-confirm').checked=false;$('food-label-apply').disabled=true;$('food-label-values').replaceChildren();$('food-label-warning').textContent='';
 }
 function clear(){
  epoch++;resetResult();$('food-label-photo').value='';$('food-label-text').value='';status('');
 }
 function interpret(){
   resetResult();
   const text=$('food-label-text').value.trim();
   if(!text){status('Afegeix el text de la taula abans de llegir-lo.');return;}
   const found=readFoodLabel(text);
   if(!found.unit){status('No he pogut identificar una columna inequívoca per 100 g o 100 ml. No copiaré valors. Torna a provar amb la taula sencera.');return;}
   if(!Object.keys(found.values).length){status('He identificat la unitat, però no hi ha cap valor prou clar per copiar.');return;}
   pending={...found,origin,productId:opts.getProductId()};
   status('Proposta per 100 '+found.unit+'. Revisa-la abans de copiar-la a la fitxa.');
   const list=$('food-label-values');
   for(const [key,[label,unit]] of Object.entries(opts.nutrients)){
      list.append(el('dt',label),el('dd',Object.hasOwn(found.values,key)?fmt.format(found.values[key])+' '+unit:'Sense dada'));
   }
   $('food-label-warning').textContent=found.review.length?'Cal revisar: '+found.review.map(k=>opts.nutrients[k][0]).join(', ')+'. Aquests valors no es copiaran.':'Els camps que no apareixen a la taula quedaran en blanc.';
   $('food-label-result').hidden=false;
 }
 $('food-label-read').onclick=interpret;
 $('food-label-text').oninput=()=>{epoch++;origin='text';resetResult();status('');};
 $('food-label-confirm').onchange=e=>{$('food-label-apply').disabled=!e.target.checked||!pending;};
 $('food-label-apply').onclick=()=>{
   if(!pending||!$('food-label-confirm').checked)return;
   if(pending.productId!==opts.getProductId()){resetResult();status('El producte ha canviat. Torna a llegir la seva taula.');return;}
   try{if(opts.apply(pending)){resetResult();status('Copiat al formulari. Encara no s’ha desat.');}}
   catch(e){status(e.message);}
 };
 $('food-label-photo').onchange=()=>{epoch++;resetResult();status('');};
 $('food-label-scan').onclick=async()=>{
   if(scanning)return;
   resetResult();
   const img=$('food-label-photo').files?.[0];
   if(!img){status('Tria una foto abans de llegir-la.');return;}
   if(!['image/jpeg','image/png','image/webp'].includes(img.type)||img.size>12*1024*1024){status('Tria una foto JPEG, PNG o WebP de fins a 12 MB.');return;}
   if(typeof opts.ocr!=='function'){status('El lector de fotos no està disponible. Pots copiar el text de la taula.');return;}
   const stamp=++epoch;scanning=true;$('food-label-scan').disabled=true;$('food-label-read').disabled=true;
   status('Llegint la foto al dispositiu…');
   let worker;
   try{
     const engine=await opts.ocr();
     if(stamp!==epoch)return;
     worker=await engine.createWorker('spa');
     if(stamp!==epoch)return;
     await worker.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'});
     const result=await worker.recognize(img);
     if(stamp!==epoch)return;
     origin='photo';$('food-label-text').value=String(result.data.text??'').slice(0,16000);
     interpret();
   }catch{if(stamp===epoch)status('No s’ha pogut llegir la foto. Pots tornar-la a triar o enganxar el text de la taula.');}
   finally{try{await worker?.terminate();}catch{}scanning=false;$('food-label-scan').disabled=false;$('food-label-read').disabled=false;}
 };
 return {clear(){clear();origin='text';}};
}
