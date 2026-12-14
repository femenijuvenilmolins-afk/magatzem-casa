const aliases=[
 ['kcal',/^(?:valor\s+energetic[oa]|energetic[oa]|energia|energy)\b/],
 ['saturated',/^(?:(?:de\s+(?:las|les)\s+qual[es]+\s+|de\s+las\s+cuales\s+|of\s+which\s+)?(?:acidos\s+grasos\s+)?saturad[aeo]s?|saturates)\b/],
 ['fat',/^(?:greixos|greix|grasas|grasa|fat)\b/],
 ['sugars',/^(?:(?:de\s+los\s+cuales\s+|dels\s+quals\s+|of\s+which\s+)?(?:azucares|sucres|sugars))\b/],
 ['carbs',/^(?:hidrats?\s+de\s+carboni|hidratos?\s+de\s+carbono|carbohydrates?)\b/],
 ['fiber',/^(?:fibra(?:\s+alimentaria)?|fibre|fiber)\b/],
 ['protein',/^(?:proteinas?|proteines?|proteins?)\b/],
 ['salt',/^(?:sal|salt)\b/]
];
const norm=x=>x.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[‐–—]/g,'-');
function identify(s){
 s=s.replace(/^[|\[\]•·*\s]+/g,'').replace(/^[-]\s*(?=[a-z])/i,'');
 for(const [field,pattern] of aliases){const m=s.match(pattern);if(m)return {field,tail:s.slice(m[0].length).trim()};}
 return null;
}
function header(line){
 const text=line.replace(/^(?:(?:valor(?:es|s)?|informacion|informacio)\s+(?:nutricional(?:es|s)?|mitjan[as]|medi[oa]s?)\s*[:|\t-]*\s*)/,'');
 if(/%|\b(?:envase|pack|paquet|peso|pes|net|neto)\b/.test(text))return [];
 const re=/\b(\d{1,4}(?:[.,]\d+)?)\s*(ml|g)\b/g;
 const found=[...text.matchAll(re)].map(m=>({n:Number(m[1].replace(',','.')),unit:m[2]}));
 const rest=text.replace(re,'').replace(/\b(?:por|per|for|cada|de|racion|racio|porcion|porcio|rebanada|llesca|serving|ir)\b/g,'').replace(/[|/();:\t\s-]/g,'');
 return rest||!found.length?[]:found;
}
const qtyRE=/(?:([<>≤≥±~≈+\-−]\s*|menos\s+de\s+|menys\s+de\s+|mas\s+de\s+|mes\s+de\s+|aprox\.?\s*))?(\d+(?:[.,]\d+)?)\s*(kcal|kj|mg|g)?(?=\W|$)/g;
function readRow(row,k,index,count){
 let tail=row.trim().replace(/^[:|\t\s]+/,'');
 const unitFromLabel=tail.match(/^\(\s*(kcal|kj|mg|g)\s*\)\s*[:|\t\s]*/);
 if(unitFromLabel)tail=tail.slice(unitFromLabel[0].length);
 if(k==='kcal'&&unitFromLabel?.[1]==='kcal')tail=tail.replace(/\(\s*\d+(?:[.,]\d+)?\s*kj\s*\)/g,'');
 if(/\d[.,]\d+[.,]\d|\d+\s*%/.test(tail))return null;
 let nums=[...tail.matchAll(qtyRE)];
 if(k==='kcal'&&nums.some(m=>m[3]==='kcal'))nums=nums.filter(m=>m[3]!=='kj');
 if(nums.length!==count||!nums[index])return null;
 const n=nums[index], value=Number(n[2].replace(',','.')), u=n[3]??unitFromLabel?.[1];
 if(n[1]||!Number.isFinite(value)||!u)return null;
 if(k==='kcal')return u==='kcal'&&value<=900?value:null;
 const grams=u==='mg'?value/1000:u==='g'?value:NaN;
 return Number.isFinite(grams)&&grams<=100?grams:null;
}
export function readFoodLabel(input){
 const lines=norm(String(input??'').slice(0,16000)).split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const first=lines.findIndex(x=>identify(x));
 const columns=lines.slice(0,first<0?lines.length:first).flatMap(header);
 const hundreds=columns.map((x,i)=>x.n===100?i:-1).filter(i=>i>=0);
 if(hundreds.length!==1||columns.length>4)return {unit:null,values:{},review:[]};
 const index=hundreds[0], unit=columns[index].unit, rows=new Map();
 for(let i=first;i>=0&&i<lines.length;i++){
   const found=identify(lines[i]);
   if(!found)continue;
   let tail=found.tail;
   for(let j=i+1;j<lines.length&&j<=i+columns.length&&/^(?:<\s*)?\d/.test(lines[j]);j++)tail+=' | '+lines[j];
   const value=readRow(tail,found.field,index,columns.length);
   if(rows.has(found.field)&&rows.get(found.field)!==value)rows.set(found.field,null);
   else rows.set(found.field,value);
 }
 if(rows.get('sugars')>rows.get('carbs')+0.05 && Number.isFinite(rows.get('carbs')))rows.set('sugars',null);
 if(rows.get('saturated')>rows.get('fat')+0.05 && Number.isFinite(rows.get('fat')))rows.set('saturated',null);
 return {unit,values:Object.fromEntries([...rows].filter(([,v])=>v!==null)),review:[...rows].filter(([,v])=>v===null).map(([k])=>k)};
}
