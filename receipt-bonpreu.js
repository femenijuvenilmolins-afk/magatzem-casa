/* Bonpreu/Esclat digital ticket images. No upload; require the printed total
   to reconcile before proposing the product rows. */
(function(root){
  'use strict';
  const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
  const price=/^(\d{1,5})[.,](\d\d)$/;
  const cents=s=>{const m=String(s).match(price);return m?100*Number(m[1])+Number(m[2]):null};
  const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
  const label=s=>norm(s).replace(/^[\W_]+/,'');
  const points=s=>/^(?:PUNTS|PUNTOS)\s+(?:DIGITAL|FIDEL)/.test(label(s));
  const brand=s=>/BON\s*PREU|ESCLAT/i.test(s);
  function tsvLines(tsv,scale){
    const lines=new Map();
    for(const line of String(tsv).split(/\r?\n/)){
      const a=line.split('\t');
      if(a[0]!=='5'||a.length<12||!a[11].trim())continue;
      const key=a.slice(1,5).join(':');
      if(!lines.has(key))lines.set(key,[]);
      lines.get(key).push({x:Number(a[6])/scale,y:Number(a[7])/scale,w:Number(a[8])/scale,h:Number(a[9])/scale,text:a.slice(11).join(' ')});
    }
    return [...lines.values()].map(words=>words.sort((a,b)=>a.x-b.x)).sort((a,b)=>Math.min(...a.map(w=>w.y))-Math.min(...b.map(w=>w.y)));
  }
  // Repeated digits printed in the same column have nearly identical pixels.
  // Build independent votes from the other legible prices, not from their sum.
  function tinyAmount(word,column,pixels,anchors){
    if(!pixels||column.width<22||column.width>26||column.height<6||column.height>8||Math.abs(word.x-column.x)>1.4||word.w<20||word.w>30)return null;
    const {data,width,height}=pixels;
    const x=Math.round(column.x), y=Math.round(word.y);
    const raw=word.text.match(/^(\d)[.,](\d)(\d)$/);
    if(x<1||x+25>=width||y<0||y+7>height)return null;
    const candidates=anchors.filter(w=>w!==word&&Math.abs(w.w-column.width)<2.5);
    function bitmap(to,y0){
      const samples=[];
      for(let j=0;j<7;j++)for(let k=-1;k<5;k++){
        const i=((y0+j)*width+x+to+k)*4;
        samples.push((data[i]+data[i+1]+data[i+2])/3);
      }
      return samples;
    }
    const decoded=[];
    for(const [index,offset] of [0,13,20].entries()){
      const target=bitmap(offset,y);
      const scores=candidates.map(w=>{
        const oy=Math.round(w.y), match=w.text.match(/^(\d)[.,](\d)(\d)$/);
        if(oy<0||oy+7>height||!match)return null;
        const digit=match[index+1], ref=bitmap(offset,oy);
        const delta=ref.reduce((sum,v,i)=>sum+Math.abs(v-target[i]),0);
        return {digit,delta};
      }).filter(Boolean).sort((a,b)=>a.delta-b.delta);
      let value=raw?.[index+1];
      if(scores.length&&scores[0].delta<=510){
        const votes={};
        for(const v of scores.filter(s=>s.delta<=scores[0].delta+235&&s.delta<=580))votes[v.digit]=(votes[v.digit]||0)+1;
        const ranking=Object.entries(votes).sort((a,b)=>b[1]-a[1]);
        const clear=ranking.length===1||ranking[0][1]>ranking[1][1];
        if(clear&&(ranking[0][1]>=2||scores[1]?.delta-scores[0].delta>620))value=ranking[0][0];
      }
      if(value===undefined)return null;
      decoded.push(Number(value));
    }
    return 100*decoded[0]+10*decoded[1]+decoded[2];
  }
  function parse(lines,pixels){
    const joined=lines.map(words=>words.map(w=>w.text).join(' '));
    if(!brand(joined.join('\n'))||!joined.some(s=>points(s)||/\bUNITATS\b|\bNET\s+[X×]\b/i.test(s)))return null;
    const end=joined.findIndex(s=>/^T[O0]TAL\s+(?:€\s*)?\d+[.,]\d{2}\s*€?$/i.test(s));
    if(end<0)return {rows:[],reason:'No s’ha pogut llegir el total del tiquet Bonpreu/Esclat.'};
    const printed=cents(joined[end].trim().match(/\d+[.,]\d{2}/)[0]);
    const prior=lines.slice(0,end);
    const valid=prior.map(a=>a.at(-1)).filter(w=>/^\d[.,]\d\d$/.test(w.text));
    const anchors=valid.filter(w=>valid.filter(v=>Math.abs(v.x-w.x)<=1.4).length>=Math.max(3,valid.length*.35));
    const col=anchors.length?{x:median(anchors.map(w=>w.x)),width:median(anchors.map(w=>w.w)),height:median(anchors.map(w=>w.h))}:null;
    const rows=[];let pending=null, invalid=false;
    for(const words of prior){
      const last=words.at(-1);
      const aligned=col&&Math.abs(last.x-col.x)<Math.max(2.5,col.width*.40);
      const text=words.slice(0,aligned?-1:words.length).map(w=>w.text).join(' ').trim();
      const entry=label(text);
      if(points(text)||/^(?:EFECTI|CANVI|IVA\b|TOTAL|SUBTOTAL|TARGETA|TARJETA|BON\s*PREU\s*(?:,|SAU)|TIQUET\b|TICKET\b)/.test(entry))continue;
      if(/^\d{1,2}\s+UNITATS?\s+[X×]/.test(entry)){
        const q=Number(entry.match(/^\d+/)[0]);
        const unit=cents(last.text), previous=rows.at(-1);
        if(previous&&previous.qty===1&&q>=2&&q<=99&&unit!==null&&q*unit===Math.round(previous.total*100))previous.qty=q;else invalid=true;
        continue;
      }
      if(/^\d[.,][\d€]{2,4}\s*[XK]*KG?\s+NET\s+[X×]/i.test(text)){
        if(!pending||!aligned){invalid=true;pending=null;continue}
        const n=tinyAmount(last,col,pixels,anchors)??cents(last.text);
        if(n===null||n<=0)invalid=true;else rows.push({name:pending,qty:1,total:n/100});
        pending=null;
        continue;
      }
      const name=text.replace(/^[\s—–-]+/,'').replace(/\b0(?=[A-ZÀ-Ü]{2})/g,'O').replace(/(?<=[A-ZÀ-Ü])4(?=[A-ZÀ-Ü])/g,'A').replace(/\b2(?=[A-ZÀ-Ü]{2})/g,'A').replace(/\bTOMACUET\b/gi,'TOMÀQUET').trim();
      if(!/[A-ZÀ-Ü]{3}/i.test(name)||/^\d/.test(name))continue;
      if(aligned){
        const n=tinyAmount(last,col,pixels,anchors)??cents(last.text);
        if(pending||n===null||n<=0)invalid=true;
        if(n>0)rows.push({name,qty:1,total:n/100});
        pending=null;
      }else if(!/^(?:DESCRIPCI|DATA\b|NIF\b)/.test(entry)){
        if(pending)invalid=true;
        pending=name;
      }
    }
    if(invalid||pending||!rows.length||rows.reduce((sum,r)=>sum+Math.round(r.total*100),0)!==printed)
      return {rows:[],reason:'Els articles no quadren amb el total del tiquet Bonpreu/Esclat. No s’han proposat imports sense verificar.'};
    return {rows,printed};
  }
  async function read(file,worker){
    const bitmap=await createImageBitmap(file);
    try{
      const scale=Math.min(4,Math.max(1,1600/bitmap.width),Math.max(1,4300/bitmap.height));
      const source=document.createElement('canvas');source.width=bitmap.width;source.height=bitmap.height;
      const raw=source.getContext('2d',{willReadFrequently:true});raw.drawImage(bitmap,0,0);
      const pixels=raw.getImageData(0,0,source.width,source.height);
      const enlarged=document.createElement('canvas');enlarged.width=Math.round(bitmap.width*scale);enlarged.height=Math.round(bitmap.height*scale);
      const ctx=enlarged.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,0,0,enlarged.width,enlarged.height);
      const img=ctx.getImageData(0,0,enlarged.width,enlarged.height);
      for(let i=0;i<img.data.length;i+=4){
        const v=img.data[i]*.299+img.data[i+1]*.587+img.data[i+2]*.114>176?255:0;
        img.data[i]=img.data[i+1]=img.data[i+2]=v;
      }
      ctx.putImageData(img,0,0);
      await worker.setParameters({tessedit_pageseg_mode:'6'});
      const {data}=await worker.recognize(enlarged,{}, {text:true,tsv:true});
      const lines=tsvLines(data.tsv||'',scale);
      const straightforward=parse(lines);
      const result=straightforward?.rows.length?straightforward:parse(lines,pixels);
      return result&&{...result,raw:data.text||''};
    }finally{bitmap.close()}
  }
  const api={parse,read,tsvLines};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ReceiptBonpreu=api;
})(typeof window==='undefined'?globalThis:window);
