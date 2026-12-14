export function demoPdf({ total = '5,67', ticket = 'PROVA-0001', missingPrice = false, stamp = '' } = {}) {
  const lines = [
    'MERCADONA - DOCUMENT FICTICI', '14/12/2026', 'TIQUET: ' + ticket,
    '1 PA INTEGRAL 0,90', '1 FORMATGE SEMICURAT 2,52',
    '1 PERNIL CUIT' + (missingPrice ? '' : ' 2,25'),
    'TOTAL A PAGAR ' + total, 'EFECTIU 50,00', 'CANVI 44,33', stamp
  ];
  const stream = 'BT /F1 14 Tf 50 780 Td 21 TL ' + lines.map(line => '(' + line.replace(/[()\\]/g, '\\$&') + ') Tj T*').join(' ') + ' ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream'
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((value,i) => { offsets.push(pdf.length); pdf += (i+1) + ' 0 obj\n' + value + '\nendobj\n'; });
  const start = pdf.length;
  pdf += 'xref\n0 6\n0000000000 65535 f \n' + offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('') +
    'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF\n';
  return new TextEncoder().encode(pdf);
}
