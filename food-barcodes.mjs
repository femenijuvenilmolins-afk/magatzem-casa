const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
const G=['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'];
const parity=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
const patterns=(list,kind)=>list.map((bits,digit)=>({digit,kind,runs:[...bits.matchAll(/0+|1+/g)].map(m=>m[0].length)}));
const left=[...patterns(L,'L'),...patterns(G,'G')],right=patterns(L,'R');
const guard=[0,1,2,27,28,29,30,31,56,57,58];
const sum=xs=>xs.reduce((a,b)=>a+b,0);

export function validEan13(code){
 return typeof code==='string'&&/^\d{13}$/.test(code)&&[...code].reduce((acc,d,i)=>acc+Number(d)*(i%2?3:1),0)%10===0;
}
function digit(runs,patterns,scale){
 const width=sum(runs)/7;
 if(width<0.7*scale||width>1.3*scale)return null;
 let best=null,score=Infinity,second=Infinity;
 for(const p of patterns){
   const error=p.runs.reduce((a,n,i)=>a+(runs[i]/width-n)**2,0);
   if(error<score){second=score;score=error;best=p;}else second=Math.min(second,error);
 }
 return score<0.72&&second-score>0.27?best:null;
}
function decode(runs,quietLeft,quietRight){
 const scale=sum(runs)/95;
 if(scale<1.4||quietLeft<scale*2.7||quietRight<scale*2.7||guard.some(i=>Math.abs(runs[i]/scale-1)>0.62)) return null;
 let par='',digits='';
 for(let i=0;i<6;i++){
   const d=digit(runs.slice(3+i*4,7+i*4),left,scale);if(!d)return null;
   par+=d.kind;digits+=d.digit;
 }
 const leader=parity.indexOf(par);
 if(leader<0)return null;
 for(let i=0;i<6;i++){
   const d=digit(runs.slice(32+i*4,36+i*4),right,scale);if(!d)return null;
   digits+=d.digit;
 }
 const code=leader+digits;
 return validEan13(code)?code:null;
}
export function readEanCodes(pixels,width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<150||height<30||pixels.length!==width*height*4)return [];
 const votes=new Map(),step=Math.max(2,Math.floor(height/125));
 for(let y=step;y<height-step;y+=step){
   const ids=new Set(), grey=new Uint8Array(width);
   for(let x=0;x<width;x++){
     const off=(y*width+x)*4;
     grey[x]=pixels[off+3]<128?255:(pixels[off]*77+pixels[off+1]*150+pixels[off+2]*29)>>8;
   }
   for(const level of [65,110,145,175,195,215]){
     const runs=[];let dark=grey[0]<level, length=1;
     for(let x=1;x<width;x++){
       const next=grey[x]<level;
       if(next===dark)length++;else {runs.push([dark,length]);dark=next;length=1;}
     }
     runs.push([dark,length]);
     for(let i=1;i+59<runs.length;i++){
       if(!runs[i][0]||runs[i-1][1]<4||runs[i+59][1]<4)continue;
       const range=runs.slice(i,i+59).map(r=>r[1]);
       const a=decode(range,runs[i-1][1],runs[i+59][1]),b=decode(range.reverse(),runs[i+59][1],runs[i-1][1]);
       if(a)ids.add(a);if(b)ids.add(b);
     }
   }
   for(const id of ids)votes.set(id,(votes.get(id)??0)+1);
 }
 return [...votes].filter(([,n])=>n>=3).sort((a,b)=>b[1]-a[1]).map(([id])=>id);
}
const base='https://prod-mercadona.imgix.net/images/';
const name='Pa de motlle integral Hacendado, 460 g';
const profiles=Object.freeze({
 '8480000823281':{image:'83e5df8b5d39c385cbd4088b1b599364.jpg',values:{kcal:231,fat:2.4,saturated:0.5,carbs:37,sugars:2.5,fiber:7.1,protein:12,salt:1}},
 '8402001024184':{image:'924253a1e74e202444a35e7bf273e553.jpg',values:{kcal:248,fat:3.8,saturated:0.7,carbs:41,sugars:2.5,fiber:7.5,protein:8.7,salt:1.2}}
});
export function officialFoodLabel(input){
 const ean=String(input??'').replace(/\s+/gu,'');
 if(!validEan13(ean)||!Object.hasOwn(profiles,ean))return null;
 const p=profiles[ean];
 return {ean,name,unit:'g',values:{...p.values},review:[],url:base+p.image};
}
