export const NUTRIENTS=Object.freeze({
 kcal:['Energia','kcal'],fat:['Greixos','g'],saturated:['Saturats','g'],carbs:['Hidrats de carboni','g'],
 sugars:['Sucres','g'],fiber:['Fibra','g'],protein:['Proteïnes','g'],salt:['Sal','g']
});
export const CATEGORIES=Object.freeze({
 breakfast:'Esmorzars',lunch:'Dinars',dinner:'Sopars',snack:'Entre hores',drinks:'Begudes'
});
const nutrients=Object.keys(NUTRIENTS);
const productExists=(db,id)=>db.items.some(p=>p.id===id);
export const emptyFoodState=db=>({cards:Array.isArray(db?.foods?.cards)?db.foods.cards:[],meals:Array.isArray(db?.foods?.meals)?db.foods.meals:[]});
function decimal(input,max){
 if(input===null||input===undefined||String(input).trim()==='')return null;
 const s=String(input).trim();
 if(!/^\d{1,5}(?:[.,]\d{1,4})?$/.test(s)) throw Error('Introdueix un número vàlid, sense signes ni unitats.');
 const value=Number(s.replace(',','.'));
 if(value>max)throw Error('El valor no és vàlid per a aquest camp.');
 return value;
}
export function putFood(db,card){
 if(!productExists(db,card.productId))throw Error('Tria un producte de l’inventari.');
 if(!['g','ml'].includes(card.unit))throw Error('Tria la unitat de l’etiqueta.');
 const values=Object.fromEntries(nutrients.map(key=>[key,decimal(card.values?.[key],key==='kcal'?900:100)]));
 if(nutrients.every(key=>values[key]===null))throw Error('Introdueix almenys un valor de l’etiqueta.');
 if(values.sugars!==null&&values.carbs!==null&&values.sugars>values.carbs+0.05)throw Error('Els sucres no poden superar els hidrats.');
 if(values.saturated!==null&&values.fat!==null&&values.saturated>values.fat+0.05)throw Error('Els saturats no poden superar els greixos totals.');
 const source=String(card.source??'').trim();
 if(!source || source.length>300)throw Error('Indica la font, per exemple «Etiqueta de l’envàs».');
 const foods=emptyFoodState(db);
 const next={productId:card.productId,unit:card.unit,values,source};
 return {...db,foods:{...foods,cards:[...foods.cards.filter(c=>c.productId!==card.productId),next]}};
}
export function putMeal(db,meal){
 const foods=emptyFoodState(db);
 const name=String(meal.name??'').trim();
 if(!name||name.length>100||!Object.hasOwn(CATEGORIES,meal.category)||typeof meal.id!=='string'||!meal.id||meal.id.length>60)throw Error('Revisa el nom i l’apartat de la combinació.');
 if(!Array.isArray(meal.parts)||!meal.parts.length||meal.parts.length>40)throw Error('Afegeix entre un i quaranta aliments.');
 const parts=meal.parts.map(p=>{
   const card=foods.cards.find(c=>c.productId===p.productId);
   if(!card||!productExists(db,p.productId))throw Error('Aquest producte no té una fitxa nutricional disponible.');
   if(p.unit!==card.unit)throw Error('Comprova la unitat: no es converteixen grams a mil·lilitres.');
   const amount=decimal(p.amount,10000);
   if(amount===null||amount<=0)throw Error('Introdueix una quantitat superior a zero.');
   return {productId:p.productId,amount,unit:p.unit};
 });
 const next={id:meal.id,category:meal.category,name,parts};
 return {...db,foods:{...foods,meals:[...foods.meals.filter(m=>m.id!==meal.id),next]}};
}
export function removeMeal(db,id){
 const foods=emptyFoodState(db);
 return {...db,foods:{...foods,meals:foods.meals.filter(m=>m.id!==id)}};
}
export function mealNutrition(db,meal){
 const foods=emptyFoodState(db), parts=Array.isArray(meal.parts)?meal.parts:[], issues=[];
 const totals=Object.fromEntries(nutrients.map(k=>[k,parts.length?0:null]));
 for(const part of parts){
  const card=foods.cards.find(c=>c.productId===part.productId);
  const known=card&&productExists(db,part.productId)&&card.unit===part.unit&&Number.isFinite(part.amount)&&part.amount>0;
  if(!known)issues.push(part.productId);
  for(const key of nutrients){
   const value=known?card.values?.[key]:null;
   if(!Number.isFinite(value)||value<0)totals[key]=null;
   else if(totals[key]!==null)totals[key]+=value*(part.amount/100);
  }
 }
 return {totals,issues};
}
