import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {demoPdf} from './fixture.mjs';
import {emptyInbox, importPdf, confirmReceipt} from './inbox.mjs';

const read = bytes => execFileSync('pdftotext',['-layout','-','-'], {input:Buffer.from(bytes),encoding:'utf8'});

test('Extracts three exact lines and reconciles the actual PDF, without touching simulated stock', async () => {
  const {inbox,detail} = await importPdf(emptyInbox(), demoPdf(), read);
  assert.equal(detail.status,'pending');
  assert.equal(detail.date,'2026-12-14');
  assert.deepEqual(detail.rows.map(r=>[r.name,r.qty,r.cents]),[['PA INTEGRAL',1,90],['FORMATGE SEMICURAT',1,252],['PERNIL CUIT',1,225]]);
  assert.equal(detail.totalCents,567);
  assert.deepEqual(inbox.stock,{});
});
test('Rejects an identical PDF and a regenerated copy with the same operation', async () => {
  const {inbox} = await importPdf(emptyInbox(), demoPdf(), read);
  for(const stamp of ['', 'REPRINT']){
    const next = await importPdf(inbox, demoPdf({stamp}), read);
    assert.equal(next.duplicate,true);
    assert.equal(next.inbox.receipts.length,1);
  }
  assert.equal((await importPdf(inbox,demoPdf({ticket:'PROVA-0002'}),read)).inbox.receipts.length,2);
});
test('A mismatched or incomplete PDF requires review and cannot alter stock', async () => {
  for(const fixture of [{total:'5,68'},{missingPrice:true}]){
    const {inbox,detail} = await importPdf(emptyInbox(),demoPdf(fixture),read);
    assert.equal(detail.status,'review');
    assert.throws(()=>confirmReceipt(inbox,detail.id),/pendent/);
    assert.deepEqual(inbox.stock,{});
  }
});
test('Confirmation changes simulated stock only once; reimport cannot repeat it', async () => {
  const {inbox,detail} = await importPdf(emptyInbox(),demoPdf(),read);
  const confirmed=confirmReceipt(inbox,detail.id);
  assert.equal(confirmed.stock['PA INTEGRAL'],1);
  assert.equal(confirmed.receipts[0].status,'confirmed');
  assert.deepEqual(inbox.stock,{});
  assert.throws(()=>confirmReceipt(confirmed,detail.id),/pendent/);
  assert.equal((await importPdf(confirmed,demoPdf(),read)).duplicate,true);
});
test('Disagrees on the same operation only to flag a conflict, not silently replace',async()=>{
 const {inbox}=await importPdf(emptyInbox(),demoPdf(),read);
 const next=await importPdf(inbox,demoPdf({total:'5,68'}),read);
 assert.equal(next.conflict,true);
 assert.equal(next.inbox.receipts.length,1);
 assert.equal(next.inbox.receipts[0].totalCents,567);
});
test('A non-PDF or PDF without selectable text is not treated as a purchase', async () => {
  await assert.rejects(importPdf(emptyInbox(),new Uint8Array([0]),read),/PDF/);
  const next=await importPdf(emptyInbox(),demoPdf(),()=> '');
  assert.equal(next.detail.status,'review');
  assert.equal(next.detail.totalCents,null);
  assert.deepEqual(next.inbox.stock,{});
});
