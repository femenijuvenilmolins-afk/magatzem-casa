const test=require('node:test');
const assert=require('node:assert/strict');
const {strictRows,selectPass}=require('./receipt-photo.js');
const a="Descripció P. Unit Imp.(€)\n1 PRODUCTE ALFA 0,90\n1 PRODUCTE BETA 2,52\n1 PRODUCTE GAMMA 2,25\nTOTAL (€) 5,67\nTARGETA BANCÀRIA 5,67";
test('llegeix tres articles i no confon total ni pagament',()=>assert.deepEqual(strictRows(a).map(x=>[x.name,x.qty,x.total]),[['PRODUCTE ALFA',1,.9],['PRODUCTE BETA',1,2.52],['PRODUCTE GAMMA',1,2.25]]));
test('inclou la línia d’un tiquet curt si l’OCR ha esborrat el marcador de quantitat',()=>assert.deepEqual(strictRows('{ PRODUCTE GAMMA 2,25\nTATAL (€) 2,25').map(x=>[x.name,x.total]),[['PRODUCTE GAMMA',2.25]]));
test('no converteix els imports d’IVA, retorn ni decimals il·legibles en articles',()=>assert.equal(strictRows('LLIURAMENT EFECTIU 50,00\nDEVOLUCIÓ 47,75\nBASE IMPOSABLE 2,05\n1 PRODUCTE GAMMA 225').length,0));
test('si dues passades discrepen, la del total coherent preval',()=>assert.equal(selectPass([a.replace('2,25','2,20'),a]).rows[2].total,2.25));
test('si dues passades incompletes discrepen no s’endosa l’import',()=>assert.equal(selectPass(['1 PRODUCTE GAMMA 2,25','1 PRODUCTE GAMMA 2,20']).rows[0].total,null));
test('no proposa un preu dubtós encara que canviï una lletra del nom',()=>assert.equal(selectPass(['1 PERNIL LLAUNA TALLO 2,29','1 PERNIL LLAUNA TALLS 2,25']).rows[0].total,null));
test('no proposa l’efectiu lliurat encara que l’OCR trenqui el rètol',()=>assert.equal(strictRows('LLURWENT EFECTY 50,00').length,0));
test('dues lectures tacades al final no prevalen sobre una lectura neta',()=>{
  const texts=['1 PRODUCTE ALFA 0,90\n1 PRODUCTE BETA 2,52\n1 PRODUCTE GAMMA —.. 2,75','1 PRODUCTE ALFA 0,90\n1 PRODUCTE BETA 2,52\n1 PRODUCTE GAMMA — 2,75','$1 PRODUCTE GAMMA 2,25 |'];
  assert.deepEqual(selectPass(texts).rows.map(r=>r.total),[.9,2.52,2.25]);
});
test('rebutja el rètol d’efectiu tal com va sortir al navegador',()=>{
  assert.equal(require('./receipt-photo.js').isPayment('LLTUAMMENT EFECTIO'),true);
  assert.equal(require('./receipt-photo.js').isPayment('NETEJADOR EFECTO BRILLANTE'),false);
});
