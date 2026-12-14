import {readFoodLabel} from './food-reader.mjs?v=20261214-lector2';
import {readEanCodes,validEan13,officialFoodLabel} from './food-barcodes.mjs?v=20261214-lector2';

export function mountFoodReader(root,opts){
 root.innerHTML=`
 <details class="food-card" id="food-label-details">
   <summary>Llegir etiqueta o taula</summary>
   <div class="food-form">
    <p class="tip">Tria una foto només de la taula nutricional, o copia el text de la fitxa amb l’encapçalament de la columna «100 g» o «100 ml». El lector no busca productes per Internet ni desa res automàticament.</p>
    <label>Foto de l’etiqueta<input id="food-label-photo" type="file" accept="image/jpeg,image/png,image/webp,.jpeg,.jpg,.png,.webp"></label>
    <button class="action" id="food-label-scan" type="button">Llegir foto</button>
    <div class="food-grid">
      <label>Codi de barres (opcional)<input id="food-label-ean" inputmode="numeric" maxlength="24" autocomplete="off" placeholder="13 dígits del paquet"></label>
      <button class="action" id="food-label-lookup" type="button">Comprovar codi</button>
    </div>
    <p class="tip">Si la foto conté un codi amb fitxa oficial verificada, el lector proposa aquella versió. Si no, prova de llegir la taula de la foto.</p>
    <label>Text de la taula nutricional<textarea id="food-label-text" rows="5" maxlength="16000" autocomplete="off"></textarea></label>
    <button class="action" id="food-label-read" type="button">Llegir text</button>
    <p id="food-label-status" class="tip" role="status" aria-live="polite"></p>
    <div id="food-label-result" hidden>
      <p id="food-label-identity"></p>
      <dl id="food-label-values" class="food-totals"></dl>
      <p class="tip" id="food-label-warning"></p>
      <label class="food-label-check"><input id="food-label-confirm" type="checkbox">He comprovat el producte, la unitat i els valors amb l’etiqueta.</label>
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
  pending=null;$('food-label-result').hidden=true;$('food-label-confirm').checked=false;$('food-label-apply').disabled=true;$('food-label-values').replaceChildren();$('food-label-warning').textContent='';$('food-label-identity').replaceChildren();
 }
 function clear(){
  epoch++;resetResult();$('food-label-photo').value='';$('food-label-text').value='';$('food-label-ean').value='';status('');
 }
 function interpret(){
   resetResult();
   const text=$('food-label-text').value.trim();
   if(!text){status('Afegeix el text de la taula abans de llegir-lo.');return;}
   const found=readFoodLabel(text);
   if(!found.unit){status('No he pogut identificar una columna inequívoca per 100 g o 100 ml. No copiaré valors. Torna a provar amb la taula sencera.');return;}
   if(!Object.keys(found.values).length){status('He identificat la unitat, però no hi ha cap valor prou clar per copiar.');return;}
   show(found,origin);
 }
 function show(found,method){
   pending={...found,origin:method,productId:opts.getProductId()};
   if(found.ean){
     const label=$('food-label-identity'),link=el('a','Obre l’etiqueta oficial');
     label.append(document.createTextNode(found.name+' · EAN '+found.ean+' · '));
     link.href=found.url;link.target='_blank';link.rel='noopener noreferrer';label.append(link);
   }
   status('Proposta per 100 '+found.unit+'. Revisa-la abans de copiar-la a la fitxa.');
   const list=$('food-label-values');
   for(const [key,[label,unit]] of Object.entries(opts.nutrients)){
      list.append(el('dt',label),el('dd',Object.hasOwn(found.values,key)?fmt.format(found.values[key])+' '+unit:'Sense dada'));
   }
   $('food-label-warning').textContent=found.review.length?'Cal revisar: '+found.review.map(k=>opts.nutrients[k][0]).join(', ')+'. Aquests valors no es copiaran.':'Els camps que no apareixen a la taula quedaran en blanc.';
   $('food-label-result').hidden=false;
 }
 $('food-label-read').onclick=interpret;
 $('food-label-ean').oninput=()=>{epoch++;resetResult();status('');};
 $('food-label-lookup').onclick=()=>{
   resetResult();
   const ean=$('food-label-ean').value.replace(/\s+/gu,'');
   if(!validEan13(ean)){status('El codi no és un EAN-13 vàlid. Comprova els 13 dígits.');return;}
   const found=officialFoodLabel(ean);
   if(!found){status('Encara no tenim una fitxa verificada per a aquest codi. Pots provar la foto de la taula o enganxar-ne el text.');return;}
   show(found,'official');
 };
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
   const stamp=++epoch;scanning=true;$('food-label-scan').disabled=true;$('food-label-read').disabled=true;$('food-label-lookup').disabled=true;
   status('Llegint la foto al dispositiu…');
   let worker;
   try{
     let codes=[];
     try{codes=await codesOnPhoto(img);}catch{/* Continue with label text when pixel decoding is unavailable. */}
     if(stamp!==epoch)return;
     if(codes.length>1){status('Hi ha més d’un codi llegible a la foto. Fes una foto d’un sol paquet o indica el codi correcte.');return;}
     if(codes.length===1){
       $('food-label-ean').value=codes[0];
       const known=officialFoodLabel(codes[0]);
       if(known){show(known,'official');return;}
     }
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
   finally{try{await worker?.terminate();}catch{}scanning=false;$('food-label-scan').disabled=false;$('food-label-read').disabled=false;$('food-label-lookup').disabled=false;}
 };
 return {clear(){clear();origin='text';}};
}

async function codesOnPhoto(file){
 let image,revoke;
 try{
   if(typeof createImageBitmap==='function'){
     try{image=await createImageBitmap(file);}catch{/* Some mobile browsers only decode via Image. */}
   }
   if(!image){
     revoke=URL.createObjectURL(file);
     image=await new Promise((ok,fail)=>{const a=new Image();a.onload=()=>ok(a);a.onerror=fail;a.src=revoke;});
   }
   const w=image.width,h=image.height;
   if(!w||!h||w*h>40000000)return [];
   const scale=Math.min(1,1500/Math.max(w,h)),sw=Math.max(1,Math.round(w*scale)),sh=Math.max(1,Math.round(h*scale));
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
   if(!ctx)return [];
   for(const turned of [false,true]){
     canvas.width=turned?sh:sw;canvas.height=turned?sw:sh;
     if(turned){ctx.translate(sh,0);ctx.rotate(Math.PI/2);}
     ctx.drawImage(image,0,0,sw,sh);
     const data=ctx.getImageData(0,0,canvas.width,canvas.height);
     const codes=readEanCodes(data.data,canvas.width,canvas.height);
     if(codes.length)return codes;
   }
   return [];
 }finally{if(revoke)URL.revokeObjectURL(revoke);image?.close?.();}
}
