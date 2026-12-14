import {NUTRIENTS,CATEGORIES,emptyFoodState,putFood,putMeal,removeMeal,mealNutrition} from './food-core.mjs?v=20261214-aliments1';
import {mountFoodReader} from './food-reader-ui.mjs?v=20261214-lector2';
const host=document.getElementById('aliments');
const api=window.MagatzemFoodAdapter;
if(host&&api) mount();

function mount(){
 host.innerHTML=`
 <div class="panel food-panel">
   <h2>Aliments</h2>
   <p class="tip">Fitxes dels aliments que ja tens al Magatzem. Afegeix-hi els valors de l’envàs i combina’ls per saber què aporta la teva ració. No es modifica l’estoc.</p>
   <p id="food-message" class="tip" role="status" aria-live="polite"></p>
   <details id="food-card-details" open>
    <summary>Fitxes nutricionals</summary>
    <form id="food-card-form" class="food-form">
     <div class="food-grid">
      <label>Producte del Magatzem<select id="food-product" required></select></label>
      <label>Valors de l’etiqueta per<select id="food-unit"><option value="g">100 g</option><option value="ml">100 ml</option></select></label>
     </div>
     <div id="food-reader"></div>
     <div id="food-inputs" class="food-grid"></div>
     <label>Font de les dades<input id="food-source" maxlength="300" required placeholder="Etiqueta de l’envàs o adreça de la fitxa"></label>
     <p class="tip">Si un valor no hi surt, deixa’l buit. Posa 0 només quan l’etiqueta hi digui 0.</p>
     <button id="food-card-save" class="action" type="submit">Desar fitxa</button>
    </form>
    <div id="food-cards"></div>
   </details>
 </div>
 <div class="panel food-panel">
  <h2>Què em prenc?</h2>
  <div id="food-categories" class="food-actions" aria-label="Tipus de combinació"></div>
  <div id="food-meals"></div>
  <details id="food-meal-details">
   <summary id="food-meal-title">Afegeix una combinació</summary>
   <form id="food-meal-form" class="food-form">
    <label>Nom de la combinació<input id="food-meal-name" maxlength="100" required placeholder="Ex.: Entrepà de pernil i formatge"></label>
    <p class="tip">Posa la quantitat que et prens en una ració. Pots combinar aliments i begudes.</p>
    <div id="food-parts"></div>
    <div class="food-actions">
      <button id="food-add-part" class="action" type="button">Afegeix un aliment</button>
      <button id="food-meal-save" class="action" type="submit">Desar combinació</button>
      <button id="food-cancel" class="action" type="button">Neteja el formulari</button>
    </div>
    <div id="food-preview" class="food-card"></div>
   </form>
  </details>
 </div>`;
 const $=id=>document.getElementById(id);
 const el=(tag,txt,cls)=>Object.assign(document.createElement(tag),{textContent:txt??'',className:cls??''});
 const button=(label,fn)=>{const b=el('button',label,'action');b.type='button';b.onclick=fn;return b;};
 const fmt=new Intl.NumberFormat('ca-ES',{maximumFractionDigits:2});
 const product=id=>api.data().items.find(x=>x.id===id);
 const card=id=>emptyFoodState(api.data()).cards.find(x=>x.productId===id);
 const st=status=>{$('food-message').textContent=status;};
 const signature=o=>JSON.stringify(o??null);
 const cButtons=$('food-categories');
 let active='breakfast', selected='', mealId='', cardToken='null',mealToken='null',busy=false;
 let chooserToken=null,showOnce=false,reader=null,readerApplied=false;
 for(const [key,[label,unit]] of Object.entries(NUTRIENTS)){
   const wrap=el('label',label+' ('+unit+')');
   const input=el('input');input.id='food-n-'+key;input.inputMode='decimal';input.maxLength=10;
   wrap.append(input);$('food-inputs').append(wrap);
 }
 for(const [key,label] of Object.entries(CATEGORIES)){
   const b=button(label,()=>{
     if(active===key)return;
     active=key;resetMeal();renderMeals();
   });
   b.dataset.category=key;cButtons.append(b);
 }
 function setProductOptions(){
   const list=api.data().items.slice().sort((a,b)=>a.name.localeCompare(b.name,'ca'));
   const stamp=JSON.stringify(list.map(x=>[x.id,x.name]));
   if(stamp===chooserToken)return;
   chooserToken=stamp;
   const control=$('food-product');
   control.replaceChildren(new Option('Tria un producte',''),...list.map(i=>new Option(i.name,i.id)));
   if(selected&&!product(selected))fillCard('');
   control.value=selected;
 }
 function fillCard(id){
   selected=id;$('food-product').value=id;reader?.clear();readerApplied=false;
   const existing=card(id);cardToken=signature(existing);
   $('food-unit').value=existing?.unit??'g';
   $('food-source').value=existing?.source??'';
   for(const k of Object.keys(NUTRIENTS))$('food-n-'+k).value=existing?.values?.[k]??'';
 }
 function totalsBlock(values){
   const list=el('dl','','food-totals');
   for(const [key,[label,unit]] of Object.entries(NUTRIENTS)){
     list.append(el('dt',label),el('dd',Number.isFinite(values[key])?fmt.format(values[key])+' '+unit:'Sense dada'));
   }
   return list;
 }
 function renderCards(){
   const target=$('food-cards');target.replaceChildren();
   const list=emptyFoodState(api.data()).cards.filter(c=>product(c.productId)).sort((a,b)=>product(a.productId).name.localeCompare(product(b.productId).name,'ca'));
   if(!list.length){target.append(el('p','Encara no hi ha cap fitxa. Tria un aliment del Magatzem per començar.','tip'));return;}
   for(const c of list){
     const details=el('details','','food-card');
     details.append(el('summary',product(c.productId).name),el('p','Valors per 100 '+c.unit),totalsBlock(c.values),el('p','Font: '+c.source,'tip'));
     details.append(button('Edita fitxa',()=>{fillCard(c.productId);$('food-product').focus();}));
     target.append(details);
   }
 }
 function renderMeals(){
   for(const b of cButtons.children){const on=b.dataset.category===active;b.classList.toggle('food-selected',on);b.setAttribute('aria-pressed',String(on));}
   const target=$('food-meals');target.replaceChildren();
   const d=api.data(),list=emptyFoodState(d).meals.filter(m=>m.category===active).sort((a,b)=>a.name.localeCompare(b.name,'ca'));
   if(!list.length)target.append(el('p','Encara no hi ha combinacions a '+CATEGORIES[active]+'.','tip'));
   for(const m of list){
     const node=el('details','','food-card');
     const {totals,issues}=mealNutrition(d,m);
     node.append(el('summary',m.name));
     const ingredients=el('ul');
     for(const part of m.parts)ingredients.append(el('li',(product(part.productId)?.name??'Producte no disponible')+' · '+fmt.format(part.amount)+' '+part.unit));
     node.append(ingredients,el('p','Per la ració indicada'),totalsBlock(totals));
     if(issues.length)node.append(el('p','Revisa algun aliment: falta una fitxa o ha canviat la unitat.','tip'));
     const actions=el('div','','food-actions');
     actions.append(button('Edita',()=>fillMeal(m)),button('Elimina',async()=>{
       if(!confirm('Elimina «'+m.name+'»? No es tocarà l’inventari.'))return;
       if(await commit(d0=>{
         if(signature(emptyFoodState(d0).meals.find(x=>x.id===m.id))!==signature(m))throw Error('La combinació ha canviat. Torna-la a obrir.');
         return removeMeal(d0,m.id);
       },'Combinació eliminada.')&&mealId===m.id)resetMeal();
     }));
     node.append(actions);target.append(node);
   }
 }
 function addPart(part={}){
   const box=$('food-parts');
   if(box.children.length>=40){st('La combinació no pot tenir més de quaranta línies.');return;}
   const row=el('div','','food-part');
   const food=el('select');food.required=true;food.setAttribute('aria-label','Aliment');
   const qty=el('input');qty.required=true;qty.inputMode='decimal';qty.maxLength=10;qty.placeholder='Quantitat';qty.value=part.amount??'';qty.setAttribute('aria-label','Quantitat');
   const unit=el('span',part.unit??'','food-part-unit');
   row.append(food,qty,unit,button('Treu',()=>{row.remove();preview();}));box.append(row);
   syncPartOptions(row,part.productId??'');
   food.onchange=()=>{unit.textContent=card(food.value)?.unit??'';preview();};
   qty.oninput=preview;
   preview();
 }
 function syncPartOptions(row,id=row.children[0].value){
   const selector=row.children[0],choices=emptyFoodState(api.data()).cards.filter(c=>product(c.productId)).sort((a,b)=>product(a.productId).name.localeCompare(product(b.productId).name,'ca'));
   selector.replaceChildren(new Option('Tria un aliment amb fitxa',''),...choices.map(c=>new Option(product(c.productId).name,c.productId)));
   if(id&&!choices.some(c=>c.productId===id))selector.append(new Option('Fitxa no disponible',id));
   selector.value=id;
 }
 function readParts(){
   return [...$('food-parts').children].map(row=>({productId:row.children[0].value,amount:row.children[1].value,unit:row.children[2].textContent}));
 }
 function preview(){
   const box=$('food-preview');box.replaceChildren(el('strong','Càlcul per ració'));
   const parts=readParts();
   if(!parts.length||parts.some(p=>!p.productId||!/^\d{1,5}(?:[.,]\d{1,4})?$/.test(p.amount.trim())||!p.unit)){
     box.append(el('p','Tria els aliments i les seves quantitats per veure el càlcul.','tip'));return;
   }
   const {totals,issues}=mealNutrition(api.data(),{parts:parts.map(p=>({...p,amount:Number(p.amount.replace(',','.'))}))});
   if(issues.length)box.append(el('p','Revisa les quantitats i les unitats de tots els aliments.','tip'));
   box.append(totalsBlock(totals));
 }
 function resetMeal(){
   mealId='';mealToken='null';$('food-meal-name').value='';
   $('food-parts').replaceChildren();$('food-meal-title').textContent='Afegeix una combinació';
   preview();
 }
 function fillMeal(m){
   resetMeal();mealId=m.id;mealToken=signature(m);
   $('food-meal-name').value=m.name;$('food-meal-title').textContent='Edita la combinació';
   $('food-meal-details').open=true;m.parts.forEach(addPart);$('food-meal-name').focus();
 }
 async function commit(change,ok){
   if(busy)return false;
   if(!api.canWrite()){st('El Magatzem és de només lectura ara mateix. Torna-ho a provar amb connexió.');return false;}
   busy=true;$('food-card-save').disabled=true;$('food-meal-save').disabled=true;
   try{if(!await api.save(change(api.data()))){st('El canvi no s’ha desat. Revisa la versió actual abans de repetir-lo.');return false;}st(ok);return true;}
   catch(e){st(e.message);return false;}
   finally{busy=false;$('food-card-save').disabled=false;$('food-meal-save').disabled=false;}
 }
 $('food-product').onchange=e=>fillCard(e.target.value);
 $('food-card-form').onsubmit=async e=>{
   e.preventDefault();
   const id=$('food-product').value;
   const next={productId:id,unit:$('food-unit').value,source:$('food-source').value,values:Object.fromEntries(Object.keys(NUTRIENTS).map(k=>[k,$('food-n-'+k).value]))};
   const expected=cardToken;
   if(readerApplied&&next.unit!==readerApplied){st('La unitat ja no coincideix amb l’etiqueta llegida. Revisa els valors abans de desar.');return;}
   if(await commit(d=>{
     if(signature(emptyFoodState(d).cards.find(c=>c.productId===id))!==expected)throw Error('La fitxa ha canviat. Torna a seleccionar el producte i revisa-la.');
     return putFood(d,next);
   },'Fitxa desada. L’estoc no s’ha modificat.')&&selected===id)fillCard(id);
 };
 $('food-add-part').onclick=()=>addPart();
 $('food-cancel').onclick=resetMeal;
 $('food-meal-form').onsubmit=async e=>{
   e.preventDefault();
   const id=mealId||crypto.randomUUID(),expected=mealToken;
   const next={id,name:$('food-meal-name').value,category:active,parts:readParts()};
   if(await commit(d=>{
     if(signature(emptyFoodState(d).meals.find(x=>x.id===id))!==expected)throw Error('La combinació ha canviat. Torna-la a obrir per revisar-la.');
     return putMeal(d,next);
   },'Combinació desada. L’estoc no s’ha modificat.'))resetMeal();
 };
 function refresh(){
   if(host.classList.contains('active')||!showOnce){
     setProductOptions();renderCards();renderMeals();[...$('food-parts').children].forEach(row=>syncPartOptions(row));preview();showOnce=true;
   }
 }
 window.MagatzemFoods={render:refresh,reset(){fillCard('');resetMeal();st('');chooserToken=null;refresh();}};
 document.querySelector('[data-tab="aliments"]').addEventListener('click',refresh);
 reader=mountFoodReader($('food-reader'),{
   nutrients:NUTRIENTS,ocr:api.ocr,getProductId:()=>selected,
   apply({unit,values,origin,ean,url}){
     if(!selected||!product(selected))throw Error('Tria el producte del Magatzem abans de copiar els valors.');
     const hasValues=Object.keys(NUTRIENTS).some(key=>$('food-n-'+key).value!=='');
     if(hasValues&&!confirm('Substituir els valors del formulari pels que acabes de revisar? Els no llegits quedaran en blanc. Encara no es desarà res.'))return false;
     $('food-unit').value=unit;readerApplied=unit;
     for(const key of Object.keys(NUTRIENTS))$('food-n-'+key).value=values[key]??'';
     if(origin==='official')$('food-source').value='Etiqueta oficial Mercadona · EAN '+ean+' · '+url;
     else if(origin==='photo')$('food-source').value='Foto de l’etiqueta · lectura revisada';
     else $('food-source').value='';
     $('food-source').focus();st('Valors copiats al formulari. Revisa’ls i desa la fitxa quan estiguin bé.');
     return true;
   }
 });
 if(location.hash==='#aliments')document.querySelector('[data-tab="aliments"]').click();
 refresh();
}
