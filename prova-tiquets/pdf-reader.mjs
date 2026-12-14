export async function readPdfText(pdfjs,bytes) {
  // Loading a generically supplied document must not allow PDF.js to evaluate code.
  const loading = pdfjs.getDocument({data:bytes.slice(),isEvalSupported:false});
  try {
    const pdf = await loading.promise;
    if(pdf.numPages>5) throw new Error('El pilot només admet tiquets de fins a cinc pàgines.');
    const pages = [];
    for(let i=1;i<=pdf.numPages;i++){
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const rows = [];
      for(const item of content.items){
        if(!item.str?.trim() || !item.transform) continue;
        const [x,y] = item.transform.slice(4);
        let row = rows.find(candidate=>Math.abs(candidate.y-y)<3.5);
        if(!row){row={y,parts:[]};rows.push(row);}
        row.parts.push({x,text:item.str});
      }
      pages.push(rows.sort((a,b)=>b.y-a.y).map(r=>r.parts.sort((a,b)=>a.x-b.x).map(p=>p.text).join(' ')).join('\n'));
    }
    return pages.join('\n');
  } finally { await loading.destroy(); }
}
