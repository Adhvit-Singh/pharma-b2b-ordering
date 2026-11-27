import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { getAdmin, getSessionUser } from '@/lib/auth';
import { GST_RATE } from '@/lib/orders';
import { COMPANY } from '@/app/legal/company';

/** Escape user-controlled text before putting it into HTML. */
function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const money = (n: number) => `₹${n.toFixed(2)}`;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const orderId = searchParams.get('id');
  if (!orderId) {
    return NextResponse.json({ error: 'Order ID is required' }, { status: 400 });
  }

  // Only the admin or the customer who placed the order may see the invoice.
  const admin = await getAdmin();
  const sessionUser = admin ? null : getSessionUser(request);
  if (!admin && !sessionUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as any;
    if (!order || (sessionUser && order.user_phone !== sessionUser.phone)) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const items = db.prepare(`
      SELECT oi.quantity, oi.price_at_time, p.name, p.company, p.packing, p.hsn
      FROM order_items oi
      JOIN products p ON oi.product_id = p.id
      WHERE oi.order_id = ?
    `).all(orderId) as any[];

    const user = (db.prepare('SELECT * FROM users WHERE phone = ?').get(order.user_phone) as any) || {};

    let subtotal = 0;
    const rows = items.map((item, idx) => {
      const lineTotal = item.quantity * item.price_at_time;
      subtotal += lineTotal;
      return `
        <tr>
          <td class="c">${idx + 1}</td>
          <td><strong>${esc(item.name)}</strong><span class="sub">${esc(item.company)} ${item.packing ? '| ' + esc(item.packing) : ''}</span></td>
          <td class="mono">${esc(item.hsn || '3004')}</td>
          <td class="c">${item.quantity}</td>
          <td class="r mono">${money(item.price_at_time)}</td>
          <td class="r mono"><strong>${money(lineTotal)}</strong></td>
        </tr>`;
    }).join('');

    // The stored order total already includes any scheme discount and GST.
    const total = order.total as number;
    const taxable = total / (1 + GST_RATE);
    const gst = total - taxable;
    const discount = Math.max(0, subtotal - taxable);

    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Tax Invoice ${esc(order.id)}</title>
<style>
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 40px; }
  .header { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 20px; }
  .title { font-size: 22px; font-weight: 900; } .sub { display: block; font-size: 10px; color: #64748b; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px; }
  .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; font-size: 12px; }
  .box h4 { margin: 0 0 6px; font-size: 10px; text-transform: uppercase; color: #64748b; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 20px; }
  th { background: #0f172a; color: #fff; text-align: left; padding: 8px; font-size: 11px; }
  td { padding: 8px; border-bottom: 1px solid #e2e8f0; }
  .c { text-align: center; } .r { text-align: right; } .mono { font-family: monospace; }
  .totals { margin-left: auto; width: 300px; } .grand td { border-top: 2px solid #0f172a; font-weight: 900; }
  @media print { .no-print { display: none; } body { padding: 0; } }
</style></head>
<body>
  <div class="no-print" style="text-align:right;margin-bottom:16px">
    <button onclick="window.print()">Print / Save as PDF</button>
  </div>
  <div class="header">
    <div>
      <div class="title">${esc(COMPANY.legalName)}</div>
      <span class="sub">GSTIN: ${esc(COMPANY.gstin)} | Drug License: ${esc(COMPANY.drugLicense)}</span>
      <span class="sub">${esc(COMPANY.address)}</span>
    </div>
    <div style="text-align:right">
      <div class="mono" style="font-size:16px;font-weight:800">INVOICE #${esc(order.id)}</div>
      <span class="sub">Date: ${esc(order.date)}</span>
    </div>
  </div>
  <div class="grid">
    <div class="box"><h4>Billed to</h4>
      <strong>${esc(user.store_name || order.store_name)}</strong><br>
      Phone: ${esc(order.user_phone)}<br>
      ${user.address ? 'Address: ' + esc(user.address) + '<br>' : ''}
      ${user.gst_number ? 'GSTIN: ' + esc(user.gst_number) + '<br>' : ''}
      ${user.drug_license ? 'Drug License: ' + esc(user.drug_license) : ''}
    </div>
    <div class="box"><h4>Order</h4>
      Status: <strong>${esc(order.status)}</strong><br>
      Payment: 60-day credit<br>
      ${order.courier_name ? 'Courier: ' + esc(order.courier_name) + '<br>' : ''}
      ${order.tracking_id ? 'Tracking: ' + esc(order.tracking_id) : ''}
    </div>
  </div>
  <table>
    <thead><tr><th class="c">#</th><th>Product</th><th>HSN</th><th class="c">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <table class="totals">
    <tr><td>Subtotal</td><td class="r mono">${money(subtotal)}</td></tr>
    ${discount > 0.005 ? `<tr><td>Scheme discount${order.scheme_code ? ' (' + esc(order.scheme_code) + ')' : ''}</td><td class="r mono">-${money(discount)}</td></tr>` : ''}
    <tr><td>GST (${Math.round(GST_RATE * 100)}%)</td><td class="r mono">${money(gst)}</td></tr>
    <tr class="grand"><td>Grand total</td><td class="r mono">${money(total)}</td></tr>
  </table>
  <p class="sub" style="text-align:center">Computer-generated GST invoice. Billing queries: ${esc(COMPANY.phone)}</p>
</body></html>`;

    return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  } catch (err) {
    console.error('Invoice generation error:', err);
    return NextResponse.json({ error: 'Invoice generation error' }, { status: 500 });
  }
}
