export function downloadReceiptPdf(order) {
  if (!order?.id) return;
  const lines = [
    'HIGHTECH ICT SOLUTIONS — ORDER RECEIPT',
    '----------------------------------------',
    `Order Code:  ${order.id}`,
    `Client:      ${order.customerName || ''}`,
    `Phone/WA:    ${order.whatsapp || ''}`,
    `Email:       ${order.email || 'N/A'}`,
    `Service:     ${order.serviceName || ''}`,
    `Pricing:     ${order.priceLabel || 'Flexible'}${order.pages ? ` (${order.pages} pages)` : ''}${order.estimatedTotal != null ? ` - KES ${order.estimatedTotal}` : ''}`,
    `Status:      ${order.status || 'Submitted'}`,
    'Present this receipt for physical visits.'
  ];
  const esc = s => String(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  let y = 760;
  const ops = ['BT', '/F1 12 Tf', '50 790 Td', `(${esc(lines[0])}) Tj`, '/F1 10 Tf'];
  for (const l of lines.slice(1)) { ops.push(`1 0 0 1 50 ${y} Tm (${esc(l)}) Tj`); y -= 18; }
  ops.push('ET');
  const stream = ops.join('\n');
  const streamLen = new TextEncoder().encode(stream).length;
  const objs = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Courier >> endobj',
    `5 0 obj << /Length ${streamLen} >>\nstream\n${stream}\nendstream\nendobj`
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const o of objs) { offsets.push(new TextEncoder().encode(pdf).length); pdf += o + '\n'; }
  const xref = new TextEncoder().encode(pdf).length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url; a.download = `${order.id}-receipt.pdf`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
