import test from 'node:test';
import assert from 'node:assert/strict';
import {validEan13,readEanCodes,officialFoodLabel} from './food-barcodes.mjs';
function fixture(width=410,height=80,flip=false){
 const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
 const G=['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'];
 const R=L.map(x=>[...x].map(b=>b==='1'?'0':'1').join(''));
 const e='8402001024184',parity='LGLGGL';
 const code='101'+[...e.slice(1,7)].map((d,i)=>(parity[i]==='L'?L:G)[d]).join('')+'01010'+[...e.slice(7)].map(d=>R[d]).join('')+'101';
 const pix=new Uint8ClampedArray(width*height*4).fill(255);
 for(let y=10;y<60;y++)for(let x=15;x<395;x++){
  if(code[Math.floor((x-15)/4)]!=='1')continue;
  const off=(width*y+(flip?width-1-x:x))*4;pix.fill(20,off,off+3);
 }
 return pix;
}
test('validates EAN checksums and rejects partial or invalid codes',()=>{
 assert.equal(validEan13('8480000823281'),true);
 assert.equal(validEan13('8402001024184'),true);
 assert.equal(validEan13('8402001024185'),false);
 assert.equal(validEan13('402001024184'),false);
});
test('decodes an EAN across multiple scan lines in either orientation',()=>{
 for(const flip of [false,true]) assert.deepEqual(readEanCodes(fixture(410,80,flip),410,80),['8402001024184']);
 assert.deepEqual(readEanCodes(new Uint8ClampedArray(410*80*4).fill(255),410,80),[]);
});
test('distinct verified barcodes never share profiles and unlisted valid EANs have no profile',()=>{
 const old=officialFoodLabel('8 480000 823281'),actual=officialFoodLabel('8402001024184');
 assert.equal(old.values.kcal,231);
 assert.equal(old.values.protein,12);
 assert.equal(actual.values.kcal,248);
 assert.equal(actual.values.protein,8.7);
 assert.equal(actual.values.salt,1.2);
 assert.equal(actual.unit,'g');
 assert.match(actual.url,/924253a1e74e202444a35e7bf273e553/);
 assert.equal(officialFoodLabel('4006381333931'),null);
});
