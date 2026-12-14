import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyFoodState,putFood,putMeal,mealNutrition} from './food-core.mjs';
import {parseState,backupState,nextRevision} from './sync-core.mjs';

const db=()=>({schema:1,items:[{id:'pa',name:'Pa fictici',stock:1,inUse:0,min:0},{id:'caf',name:'Cafè fictici',stock:1,inUse:0,min:0}],history:[],movements:[]});
const card=(productId,unit,values)=>({productId,unit,values,source:'Etiqueta de prova'});
const meal=(parts,category='breakfast')=>({id:'m1',category,name:'Combinació de prova',parts});
const p=(productId,amount,unit)=>({productId,amount,unit});
test('Opening an old inventory does not add foods, stock or movements',()=>{
 const old=db();
 assert.deepEqual(emptyFoodState(old),{cards:[],meals:[]});
 assert.deepEqual(parseState(backupState(old)),old);
});
test('Updates one card by existing product ID and preserves inventory exactly',()=>{
 const original=db();
 const updated=putFood(putFood(original,card('pa','g',{kcal:'250'})),card('pa','g',{kcal:'240,5'}));
 assert.equal(updated.foods.cards.length,1);
 assert.equal(updated.foods.cards[0].values.kcal,240.5);
 assert.equal(updated.foods.cards[0].values.salt,null);
 assert.deepEqual(original,db());
 assert.deepEqual({...updated,foods:undefined},{...original,foods:undefined});
 assert.throws(()=>putFood(original,card('missing','g',{kcal:2})),/inventari/);
});
test('Reconciles portions from grams and millilitres without mixing units',()=>{
 const d=putFood(putFood(db(),card('pa','g',{kcal:250,protein:10,salt:1})),card('caf','ml',{kcal:4,protein:0,salt:0}));
 const m=meal([p('pa',40,'g'),p('caf',125,'ml')]);
 assert.equal(mealNutrition(d,m).totals.kcal,105);
 assert.equal(mealNutrition(d,m).totals.protein,4);
 assert.equal(mealNutrition(d,m).totals.salt,0.4);
 assert.equal(mealNutrition(d,m).totals.carbs,null);
 assert.throws(()=>putMeal(d,meal([p('caf',125,'g')])),/unitat/);
});
test('A missing nutrient is not zero; a declared zero stays zero',()=>{
 const d=putFood(putFood(db(),card('pa','g',{kcal:250,salt:0})),card('caf','ml',{kcal:4}));
 assert.equal(mealNutrition(d,meal([p('pa',25,'g')])).totals.salt,0);
 assert.equal(mealNutrition(d,meal([p('pa',25,'g'),p('caf',100,'ml')])).totals.salt,null);
 assert.equal(mealNutrition(d,meal([p('gone',25,'g')])).issues.length,1);
});
test('Rejects invalid numeric input and impossible subnutrient relationships',()=>{
 const d=db();
 for(const kcal of ['1e2','-1','1,2.4',901,Infinity]) assert.throws(()=>putFood(d,card('pa','g',{kcal})),/vàlid/);
 assert.throws(()=>putFood(d,card('pa','g',{carbs:10,sugars:20})),/sucres/i);
 assert.throws(()=>putFood(d,card('pa','g',{})),/valor/);
});
test('Saves all five sections and round-trips through the existing sync without changing counts',()=>{
 let d=putFood(db(),card('pa','g',{kcal:250}));
 for(const category of ['breakfast','lunch','dinner','snack','drinks']){
  d=putMeal(d,{...meal([p('pa',50,'g')],category),id:category});
 }
 const next=nextRevision({rev:7},7,d);
 assert.equal(next.rev,8);
 assert.deepEqual(parseState(next.payload),d);
 assert.deepEqual(d.items,db().items);
 assert.deepEqual(d.history,[]);
 assert.deepEqual(d.movements,[]);
 assert.throws(()=>putMeal(d,meal([p('pa',0,'g')])),/quantitat/);
});
