import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDocFromServer,onSnapshot} from 'firebase/firestore';
import {applyMovement} from './stock.mjs';

const projectId='demo-magatzem-sync';
const path=['households','owner-test','products','gel'];
const environment=await initializeTestEnvironment({projectId,firestore:{rules:readFileSync(new URL('./firestore.rules',import.meta.url),'utf8')}});
try {
 const a=environment.authenticatedContext('owner-test').firestore();
 const b=environment.authenticatedContext('owner-test').firestore();
 const outsider=environment.authenticatedContext('outsider').firestore();
 const visitor=environment.unauthenticatedContext().firestore();
 await environment.withSecurityRulesDisabled(async context=>{
   await setDoc(doc(context.firestore(),'allowedOwners','owner-test'),{allowed:true});
 });
 await setDoc(doc(a,...path),{name:'Gel de prova',stock:4,inUse:1});
 await test('Una compra es veu a la segona sessió i repetir-la no duplica el moviment',async()=>{
   let unsub=()=>{};
   let timer;
   try {
    const seen=new Promise((resolve,reject)=>{
     timer=setTimeout(()=>reject(new Error('El segon client no ha rebut el canvi')),8000);
     unsub=onSnapshot(doc(b,...path),snapshot=>{
      if(!snapshot.metadata.fromCache&&snapshot.data()?.stock===6)resolve(snapshot.data());
     },reject);
    });
    const data={id:'ticket-fictici-1',item:'gel',type:'purchase',units:2};
    assert.equal(await applyMovement(a,'owner-test',data),'applied');
    assert.equal((await seen).stock,6);
    assert.equal(await applyMovement(b,'owner-test',data),'duplicate');
    await assert.rejects(applyMovement(b,'owner-test',{...data,units:3}),/conflict/);
    const final=await getDocFromServer(doc(b,...path));
    assert.deepEqual(final.data(),{name:'Gel de prova',stock:6,inUse:1});
   } finally {clearTimeout(timer);unsub();}
 });
 await test('Dos consums simultanis conserven els dos moviments',async()=>{
   const base={item:'gel',type:'finish',units:1};
   await Promise.all([applyMovement(a,'owner-test',{...base,id:'done-1'}),applyMovement(b,'owner-test',{...base,id:'done-2'})]);
   assert.deepEqual((await getDocFromServer(doc(a,...path))).data(),{name:'Gel de prova',stock:4,inUse:1});
 });
 await test('Un producte sense recanvis no acaba en estoc negatiu',async()=>{
   const empty=['households','owner-test','products','buit'];
   await setDoc(doc(a,...empty),{name:'Sense recanvi',stock:0,inUse:1});
   await applyMovement(b,'owner-test',{id:'last-one',item:'buit',type:'finish',units:1});
   await assert.rejects(applyMovement(a,'owner-test',{id:'no-more',item:'buit',type:'finish',units:1}),/no unit/);
   assert.deepEqual((await getDocFromServer(doc(a,...empty))).data(),{name:'Sense recanvi',stock:0,inUse:0});
 });
 await test('Ni visitants ni altres comptes tenen accés',async()=>{
   await assertFails(getDocFromServer(doc(visitor,...path)));
   await assertFails(getDocFromServer(doc(outsider,...path)));
   await assertFails(setDoc(doc(outsider,...path),{name:'Canvi extern',stock:1,inUse:0}));
   await assertFails(setDoc(doc(outsider,'households','outsider','products','gel'),{name:'Alta externa',stock:1,inUse:0}));
   await assertFails(setDoc(doc(outsider,'allowedOwners','outsider'),{allowed:true}));
 });
 await test('Les regles rebutgen estoc negatiu i camps privats no previstos',async()=>{
   await assertFails(setDoc(doc(a,...path),{name:'Gel',stock:-1,inUse:1}));
   await assertFails(setDoc(doc(a,...path),{name:'Gel',stock:1,inUse:1,photo:'not-allowed'}));
 });
} finally {await environment.cleanup();}
