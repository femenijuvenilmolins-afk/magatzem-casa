const test=require('node:test');
const assert=require('node:assert/strict');
const {parse,tsvLines}=require('./receipt-bonpreu.js');
const fixture=[
  ['MONGETA RODONA', ['2.75',217]],
  ['CARBASSO'],
  ['0.281kg NET X 1.99/kg',['0.56',217]],
  ['OUS SOLTES',['3.60',217]],
  ['2 unitats X',['1.80',130]],
  ['PA INTEGRAL',['1.09',217]],
  ['PUNTS DIGITALS',['0.00',217]],
  ['TOTAL',['8.00',92]],
  ['EFECTIU',['50.00',217]],
  ['CANVI',['42.00',217]],
  ['BON PREU, SAU'],
];
function words(source){
  return source.map(([label, amount],i)=>[
    {x:4,y:12+i*12,w:120,h:7,text:label},
    ...(amount?[{x:amount[1],y:12+i*12,w:24,h:7,text:amount[0]}]:[]),
  ]);
}
test('pairs weighed produce and multi-unit rows, not payments or loyalty points',()=>{
  assert.deepEqual(parse(words(fixture)),{printed:800,rows:[
    {name:'MONGETA RODONA',qty:1,total:2.75},
    {name:'CARBASSO',qty:1,total:.56},
    {name:'OUS SOLTES',qty:2,total:3.60},
    {name:'PA INTEGRAL',qty:1,total:1.09},
  ]});
});
test('commas work; a changed amount prevents import',()=>{
  const comma=fixture.map(([l,a])=>[l,a?[a[0].replace('.',','),a[1]]:undefined]);
  assert.equal(parse(words(comma)).printed,800);
  comma[5]=['PA INTEGRAL',['1,08',217]];
  assert.deepEqual(parse(words(comma)).rows,[]);
});
test('an OCR error in the quantity cannot quietly become a different stock count',()=>{
  const wrong=fixture.map(x=>[...x]);
  wrong[4]=['3 unitats X',['1.80',130]];
  assert.deepEqual(parse(words(wrong)).rows,[]);
});
test('does not use this layout for Mercadona',()=>{
  assert.equal(parse(words(fixture.map(([l,a])=>[l.replace('BON PREU, SAU','MERCADONA'),a]))),null);
});
test('uses visual line order even if OCR output moves a word',()=>{
  const tsv='level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext\n'+
    '5\t1\t1\t1\t1\t1\t868\t64\t96\t28\t90\t2.75\n'+
    '5\t1\t1\t1\t1\t2\t20\t64\t240\t28\t90\tMONGETA';
  assert.deepEqual(tsvLines(tsv,4)[0].map(x=>[x.x,x.text]),[[5,'MONGETA'],[217,'2.75']]);
});
