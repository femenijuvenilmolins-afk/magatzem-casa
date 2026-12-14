import test from 'node:test';
import assert from 'node:assert/strict';
import {readFoodLabel} from './food-reader.mjs';
test('uses the 100 g column and interprets European decimals and energy correctly',()=>{
 const r=readFoodLabel('Información nutricional\n100g | 39g\nValor energético (kcal) | 243(1025kJ) | 102(431kJ)\nGrasas (g) | 2,2 | 0,9\nSaturadas (g) | 0,4 | 0,2\nHidratos de carbono (g) | 41 | 17\nAzúcares (g) | 7,1 | 3\nProteínas (g) | 10 | 4,2\nSal (g) | 1,1 | 0,46\nFibra alimentaria (g) | 8,7 | 3,7');
 assert.equal(r.unit,'g');
 assert.deepEqual(r.values,{kcal:243,fat:2.2,saturated:0.4,carbs:41,sugars:7.1,fiber:8.7,protein:10,salt:1.1});
});
test('handles a second 100 ml column, mg versus g, and explicit kJ as distinct from kcal',()=>{
 const r=readFoodLabel('Por 250 ml | Por 100 ml\nValor energético 350 kJ / 80 kcal | 140 kJ / 32 kcal\nProteínas 2,5 g | 1 g\nSal 125 mg | 50 mg');
 assert.equal(r.unit,'ml');
 assert.deepEqual(r.values,{kcal:32,protein:1,salt:0.05});
});
test('never uses a missing or ambiguous basis or a package size',()=>{
 for(const t of ['Valor energético: 410 kJ / 97 kcal\nSal 0,47 g','Tamaño envase 100 g\nSal 0,47 g','Por ración de 30 g\nSal 0,47 g','Por 100 g | Por 100 ml\nSal 0,47 g | 0,2 g']){
  const r=readFoodLabel(t);assert.equal(r.unit,null);assert.deepEqual(r.values,{});
 }
});
test('does not replace unknown, fuzzy or bounded values by 0',()=>{
 const r=readFoodLabel('Per 100 g\nSal <0,1 g\nSucres 0 g\nFibra 308\nEnergia 410 kJ\nGreixos 0.9g');
 assert.deepEqual(r.values,{fat:0.9,sugars:0});
 assert.deepEqual(r.review.sort(),['fiber','kcal','salt']);
});
test('does not guess when a row is missing a column or when two readings disagree',()=>{
 const r=readFoodLabel('Per 100 g | Por 30 g\nSal 0,1 g\nProteïnes 20 g | 6 g\nProteïnes 25 g | 7,5 g');
 assert.deepEqual(r.values,{});
 assert.deepEqual(r.review.sort(),['protein','salt']);
});
test('supports copied HTML text in successive lines and keeps missing text ambiguous',()=>{
 const r=readFoodLabel('Valors nutricionals\nPer 100 g\nPer ració de 50 g\nEnergia (kcal)\n220\n110\nHidrats de carboni (g)\n40\n20\nSal (g)\n0,4\n0,2');
 assert.deepEqual(r.values,{kcal:220,carbs:40,salt:0.4});
});
test('explicit source review rejects a nutritional claim above plausible limits',()=>{
 const r=readFoodLabel('Por 100 g\nGrasas 903 g\nSal 1 g\nHidratos de carbono 10 g\nAzúcares 20 g');
 assert.deepEqual(r.values,{carbs:10,salt:1});
 assert.deepEqual(r.review.sort(),['fat','sugars']);
});
test('rejects signed, bounded or approximate OCR values rather than changing magnitude',()=>{
 const r=readFoodLabel('Por 100 g\nSal -1 g\nAzúcares >2 g\nFibra ~3 g\nProteínas +7 g\nGrasas 0 g');
 assert.deepEqual(r.values,{fat:0});
 assert.deepEqual(r.review.sort(),['fiber','protein','salt','sugars']);
});
test('reads bilingual package labels without confusing the portion column',()=>{
 const r=readFoodLabel('100 g | 29 g\nEnergético/Energia 248 kcal | 72 kcal\nGrasas/Lípidos 3,8 g | 1,1 g\n- Saturadas/Saturados 0,7 g | 0,2 g\n- Azúcares/Açúcares 2,5 g | 0,7 g\nProteínas 8,7 g | 2,5 g');
 assert.deepEqual(r.values,{kcal:248,fat:3.8,saturated:0.7,sugars:2.5,protein:8.7});
});
