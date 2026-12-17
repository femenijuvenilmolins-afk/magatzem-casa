import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mountReceiptInbox} from '../receipt-inbox-ui.mjs';
import {makePdfRecord} from '../receipt-intake.mjs';
class El {
 constructor(tag){this.tag=tag;this.children=[];this.handlers={};}
 append(...c){this.children.push(...c)} prepend(...c){this.children.unshift(...c)}
 replaceChildren(...c){this.children=c} addEventListener(ev,f){this.handlers[ev]=f} setAttribute(){}
 remove(){this.removed=true}
 get text(){return (this.textContent??'')+this.children.map(c=>typeof c==='string'?c:c.text).join(' ')}
}
globalThis.document={createElement:t=>new El(t)};
const make=async n=>makePdfRecord(new TextEncoder().encode('%PDF-1.4\n% synthetic '+n+'\n%%EOF\n'),n+'.pdf');
const tick=async()=>new Promise(r=>setTimeout(r,25));
async function until(check){for(let i=0;i<60;i++){if(check())return;await tick()}assert.fail('automatic reader did not finish')}
function harness({readForReview,isRegistered}={}){
 const panel=new El('section');let emit;const opened=[];
 const stop=mountReceiptInbox({panel,subscribe:(d)=>{emit=d;return ()=>{}},readForReview,isRegistered,acceptForReview:(file,draft)=>opened.push({file,draft})});
 return {emit,panel,opened,stop,list:panel.children[0].children[2]};
}
test('reads new PDFs automatically, once, and only opens an editor at the user’s request',async()=>{
 const seen=[];let running=0,peak=0;const draft={rows:[{name:'PROVA PA',qty:2,total:2.4}]};
 const h=harness({readForReview:async f=>{seen.push(f.name);peak=Math.max(peak,++running);await tick();running--;return draft}});
 const a=await make('one'),b=await make('two');h.emit([a,b]);h.emit([a,b]);await until(()=>h.list.text.match(/1 article/g)?.length===2);
 assert.deepEqual(seen,['one.pdf','two.pdf']);assert.equal(peak,1);assert.equal(h.opened.length,0);
 const button=h.list.children[0].children.find(o=>o.tag==='button');
 assert.equal(button.textContent,'Revisa els articles');await button.handlers.click();
 assert.deepEqual(h.opened[0].draft,draft);assert.equal(h.opened[0].file.name,'one.pdf');
});
test('registered receipts are not read and bad or unreadable PDFs do not stop the queue',async()=>{
 const a=await make('done'),b=await make('bad'),c=await make('blank'),d=await make('good');const seen=[];
 const h=harness({isRegistered:id=>id===a.id,readForReview:async f=>{seen.push(f.name);return {rows:f.name==='blank.pdf'?[]:[{name:'PROVA'}]}}});
 h.emit([a,{...b,size:b.size+1},c,d]);await until(()=>h.list.text.includes('1 article'));
 assert.deepEqual(seen,['blank.pdf','good.pdf']);assert.match(h.list.text,/Ja registrat/);assert.match(h.list.text,/No s’ha pogut llegir/);assert.match(h.list.text,/Cap article detectat/);
 assert.equal(h.opened.length,0);
});
test('sign-out cancels effects of reads in flight',async()=>{
 let release;let done=false;
 const h=harness({readForReview:()=>new Promise(r=>{release=r})});
 h.emit([await make('private')]);await until(()=>release);h.stop();release({rows:[{name:'PRIVATE'}]});await tick();done=h.panel.children[0].removed;
 assert.equal(done,true);assert.doesNotMatch(h.list.text,/article detectat/);assert.equal(h.opened.length,0);
});
