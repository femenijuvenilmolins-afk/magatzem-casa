/* Fallback for photographed receipts. All pixel processing stays in this browser. */
(function(root){
  'use strict';
  const primary=[.165,.443,.788,.562];
  const bands=[{r:primary,delta:28},{r:primary,delta:35},{r:[.14,.445,.805,.61],delta:32},{r:[.075,.33,.94,.76],delta:32}];
  const head=[.13,.12,.84,.35];
  const clean=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
  const money=s=>Math.round(Number(s.replace(',','.'))*100);
  const endMoney=/(?:^|\s)(\d{1,4}[,.]\d{2})\s*(?:[€$|¦!§])?\s*$/;
  const noise=/^(?:[\d\s]*)(?:DESC(?:RIP|RIPCI)|P\s*UNIT|IMP\b|TOTAL|TATAL|SUBTOTAL|T0TAL|LLIURAMENT|LLURAMENT|LIURAMENT|ENTREGA|EFECTI|DEVOLUC|CANVI|CAMBIO|BASE|IVA\b|QUOTA|CUOTA|TARGET|TARJET|VISA|MASTERCARD|FACTURA|MERCADONA|REBUT|RETORN|OPERACIO|AUT\b|ARC\b|AID\b|DESCOMPTE|DESCUENTO)/;
  function isPayment(line){
    return /^(?:[\d\s]*)(?:L[IL1][A-Z]{5,}|ENTREGA|PAGO|PAGAT|COBRAT)\s+E[F7][E3]C[T7]/.test(clean(line))
      || /^(?:[\d\s]*)(?:DEVOLUCI|LLIURAMENT|LLURAMENT|CANVI\b|C[AO]MBIO\b|TARGETA\b|TARJETA\b)/.test(clean(line));
  }
  function strictRows(text){
    const rows=[];
    for(const src of String(text||'').split(/\r?\n/)){
      const line=src.replace(/^[|¦{(\[\]~'’";:$€+\-=\s]+/u,'').replace(/\s+/gu,' ').trim();
      if(isPayment(line)||noise.test(clean(line))||/\bEFEC?T[IY]/.test(clean(line))||/\d{1,2}[/:-]\d{2}/.test(line))continue;
      const m=line.match(endMoney); if(!m)continue;
      let rest=line.slice(0,m.index).trim().replace(/\s+\d{1,4}[,.]\d{2}$/,'');
      const amt=money(m[1]), q=rest.match(/^([1-9]\d?)\s+(.+)$/);
      const qty=q?Number(q[1]):1;
      if(q)rest=q[2];
      const amountUnclear=/\s+[—–−_.-]{1,6}$/.test(rest);
      const name=rest.trim().replace(/^[\W_]+|[\s;|:—–−_.-]+$/gu,'');
      if(!/^[\p{L}]/u.test(name)||name.length<5||name.length>60||name.split(' ').length<2||!/[\p{L}]{3}/u.test(name)||noise.test(clean(name))||amt<=0)continue;
      rows.push({name,qty,total:amt/100,photoFallback:true,amountUnclear});
    }
    return rows;
  }
  function observedTotal(text){
    for(const src of String(text||'').split(/\r?\n/)){
      const l=clean(src).replace(/^[|{\[\s]+/g,'');
      if(!/^T[O0A]TAL\b/.test(l))continue;
      const v=l.match(endMoney);
      if(v)return money(v[1]);
    }
    return null;
  }
  function selectPass(batch){
    const totals=new Set(batch.map(observedTotal).filter(v=>v!==null));
    const total=totals.size===1?[...totals][0]:null;
    const passes=batch.map((text,index)=>({text,index,rows:strictRows(text)}));
    for(const p of passes){
      p.sum=p.rows.reduce((s,r)=>s+Math.round(r.total*100),0);
      p.balanced=p.rows.length>0&&total!==null&&p.sum===total;
    }
    passes.sort((a,b)=>Number(b.balanced)-Number(a.balanced)||b.rows.length-a.rows.length||a.index-b.index);
    const chosen=passes[0]??{rows:[],text:'',balanced:false};
    if(!chosen.balanced)for(const row of chosen.rows){
      const sameProduct=(a,b)=>{const [wa,wb]=[clean(a).split(' '),clean(b).split(' ')];return clean(a)===clean(b)||(wa.length>=3&&wa.length===wb.length&&wa[0]===wb[0]&&wa[1]===wb[1]);};
      const peers=passes.flatMap(p=>p.rows).filter(x=>sameProduct(x.name,row.name));
      const cleanValues=new Set(peers.filter(p=>!p.amountUnclear).map(p=>p.total));
      row.total=cleanValues.size===1?[...cleanValues][0]:null;
      if(peers.some(p=>p.qty!==row.qty))row.qty=null;
    }
    return chosen;
  }
  function box(p,w,h,r){
    const mid=new Float32Array(p.length), out=new Float32Array(p.length);
    for(let y=0;y<h;y++){
      let total=p[y*w]*r;for(let i=0;i<=r;i++)total+=p[y*w+Math.min(i,w-1)];
      for(let x=0;x<w;x++){
        mid[y*w+x]=total/(2*r+1);
        total+=p[y*w+Math.min(w-1,x+r+1)]-p[y*w+Math.max(0,x-r)];
      }
    }
    for(let x=0;x<w;x++){
      let total=mid[x]*r;for(let i=0;i<=r;i++)total+=mid[Math.min(i,h-1)*w+x];
      for(let y=0;y<h;y++){
        out[y*w+x]=total/(2*r+1);
        total+=mid[Math.min(h-1,y+r+1)*w+x]-mid[Math.max(0,y-r)*w+x];
      }
    }
    return out;
  }
  function threshold(gray,w,h,r,delta=32){
    let bg=gray;for(let n=0;n<3;n++)bg=box(bg,w,h,r);
    return Uint8ClampedArray.from(gray,(v,i)=>v<bg[i]-delta?0:255);
  }
  function bandImage(bitmap,r,delta=32){
    const bw=bitmap.width,bh=bitmap.height,sx=Math.round(bw*r[0]),sy=Math.round(bh*r[1]),sw=Math.max(1,Math.round(bw*r[2])-sx),sh=Math.max(1,Math.round(bh*r[3])-sy);
    const scale=Math.min(1,1152/bw,1700/bh);
    const w=Math.max(1,Math.round(sw*scale)),h=Math.max(1,Math.round(sh*scale));
    const work=document.createElement('canvas');work.width=w;work.height=h;
    const ctx=work.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,sx,sy,sw,sh,0,0,w,h);
    const src=ctx.getImageData(0,0,w,h), gray=new Float32Array(w*h);
    for(let i=0;i<gray.length;i++)gray[i]=.299*src.data[i*4]+.587*src.data[i*4+1]+.114*src.data[i*4+2];
    const px=threshold(gray,w,h,Math.max(3,Math.round(bw*scale/115.2)),delta);
    for(let i=0;i<px.length;i++)src.data[i*4]=src.data[i*4+1]=src.data[i*4+2]=px[i];
    ctx.putImageData(src,0,0);
    const canvas=document.createElement('canvas');canvas.width=w*2+48;canvas.height=h*2+48;
    const out=canvas.getContext('2d');out.fillStyle='white';out.fillRect(0,0,canvas.width,canvas.height);out.drawImage(work,24,24,w*2,h*2);
    return canvas;
  }
  async function recover(file,worker){
    const bmp=await createImageBitmap(file);
    try{
      if(bmp.height<bmp.width*1.08)return {rows:[],raw:'',header:''};
      await worker.setParameters({tessedit_pageseg_mode:'6',tessedit_char_whitelist:''});
      const texts=[];
      for(let i=0;i<bands.length;i++){
        const {r,delta}=bands[i];const c=bandImage(bmp,r,delta);
        const out=await worker.recognize(c);
        texts.push(out.data.text||''); c.width=c.height=1;
        if(i>0){
          const parsed=texts.map(strictRows);
          const first=parsed[0];
          const agree=first.length&&first.every(r=>!r.amountUnclear)&&parsed.slice(1).some(rows=>rows.length===first.length&&rows.every((r,j)=>!r.amountUnclear&&r.total===first[j].total&&r.qty===first[j].qty&&clean(r.name)===clean(first[j].name)));
          if(selectPass(texts).balanced||agree||(i===2&&selectPass(texts).rows.length))break;
        }
      }
      const picked=selectPass(texts);
      let header='';
      if(picked.rows.length){const c=bandImage(bmp,head);header=(await worker.recognize(c)).data.text||'';c.width=c.height=1;}
      return {...picked,raw:texts.join('\n--- RETALL SEGÜENT ---\n'),header};
    }finally{bmp.close?.();}
  }
  async function recoverHeader(file,worker){
    const bmp=await createImageBitmap(file);
    try{
      if(bmp.height<bmp.width*1.08)return '';
      await worker.setParameters({tessedit_pageseg_mode:'6',tessedit_char_whitelist:''});
      const c=bandImage(bmp,head);
      try{return (await worker.recognize(c)).data.text||'';}finally{c.width=c.height=1;}
    }finally{bmp.close?.();}
  }
  const api={strictRows,observedTotal,selectPass,threshold,isPayment,recover,recoverHeader};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.ReceiptPhoto=api;
})(typeof globalThis==='undefined'?this:globalThis);
