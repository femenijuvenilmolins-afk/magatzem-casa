const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
 const p=await b.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
 const base=process.env.MAG_TEST_URL || 'http://127.0.0.1:8962';
 const errors=[];
 p.on('pageerror',e=>errors.push(String(e)));
 await p.route('**/data/pilot/*',route=>{
  const id=new URL(route.request().url()).pathname.split('/').pop().split('.')[0];
  if(id==='aldi')return route.fulfill({status:404,body:''});
  const old=id==='mercadona';
  return route.fulfill({json:{schema:1,retailer:id,checked_at:old?'2024-01-01T00:00:00Z':new Date().toISOString(),products:[
   {id:'moussel',quotes:[{price:2.99,url:'https://quecomprar.org/bonpreu/',name:'Mostra',conditions:'Comprant-ne dues',valid_until:'2099-12-31'},
      {price:1,url:'https://quecomprar.org/bonpreu/',name:'CADUCADA',valid_until:'2020-01-01'},
      {price:1,url:'javascript:alert(1)',name:'INSEGURA',valid_until:'2099-12-31'}]}]}});
 });
 await p.goto(base,{waitUntil:'domcontentloaded'});
 const before=await p.evaluate(()=>localStorage.getItem('magatzem-casa-v1'));
 await p.getByRole('button',{name:'Ofertes',exact:true}).click();
 await p.getByText('Comprant-ne dues').waitFor();
 assert.equal(await p.locator('.pilot-card').count(),5);
 assert.equal(await p.getByText('CADUCADA').count(),0);
 assert.equal(await p.getByText('INSEGURA').count(),0);
 assert.equal(await p.getByText('Sense dada vigent',{exact:false}).count(),5);
 assert.equal(await p.getByText('encara no hi ha captura disponible',{exact:false}).count(),5);
 assert.equal(await p.evaluate(()=>localStorage.getItem('magatzem-casa-v1')),before);
 assert.deepEqual(errors,[]);
 console.log('OK: 5 productes, condicions visibles, caducitat, URL insegura, sense dades i inventari intacte');
 } finally {await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
