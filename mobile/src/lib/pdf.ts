import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Product, Sale, formatCurrencyExact, formatDate } from '@/lib/api';
import { formatSaleQuantity, getSaleLineTotal, getSaleUnitPrice } from '@/lib/saleUnits';

const escapeHtml = (value: string | number | null | undefined) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;');

const numberValue = (value: string | number | null | undefined) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const generatedAt = () => new Intl.DateTimeFormat('en-NG', { dateStyle: 'long', timeStyle: 'short' }).format(new Date());

function documentShell(content: string, extraCss = '') {
  return `<!DOCTYPE html><html><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><style>
    * { box-sizing: border-box; }
    body { color: #111827; background: #ffffff; font-family: Arial, Helvetica, sans-serif; font-size: 12px; line-height: 1.45; margin: 0; padding: 24px; }
    h1, h2, h3, p { margin: 0; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #e5e7eb; padding: 9px 10px; text-align: left; vertical-align: top; }
    th { background: #374151; color: #ffffff; font-weight: 700; }
    .muted { color: #6b7280; }
    .right { text-align: right; }
    .center { text-align: center; }
    .dash { border-top: 1px dashed #9ca3af; }
    ${extraCss}
  </style></head><body>${content}</body></html>`;
}

export async function sharePdf({ html, title }: { html: string; title: string }) {
  const file = await Print.printToFileAsync({ html });
  if (!await Sharing.isAvailableAsync()) throw new Error('PDF sharing is not available on this device.');
  await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', dialogTitle: title, UTI: 'com.adobe.pdf' });
  return file.uri;
}

/** Opens Android's native print chooser. A paired Bluetooth printer appears
 * here when its Android print service is installed and enabled. */
export async function printPdf({ html }: { html: string }) {
  await Print.printAsync({ html });
}

export function inventoryPdfHtml({ shopName, shopAddress, products }: { shopName: string; shopAddress?: string | null; products: Product[] }) {
  const rows = products.map((product) => `<tr><td>${escapeHtml(product.name)}</td><td>${escapeHtml(product.categoryName || 'Uncategorised')}</td><td class="right">${escapeHtml(formatCurrencyExact(product.price))}</td><td class="center">${escapeHtml(product.stock)}</td><td>${escapeHtml(formatDate(product.createdAt, { dateStyle: 'medium' }))}</td></tr>`).join('');
  return documentShell(`<header class="shop-header"><h1>${escapeHtml(shopName || 'Supashop')}</h1>${shopAddress ? `<p class="muted">${escapeHtml(shopAddress)}</p>` : ''}</header><h2>Product Inventory List</h2><p class="muted generated">Generated on: ${escapeHtml(generatedAt())}</p><table><thead><tr><th>Product Name</th><th>Category</th><th class="right">Price</th><th class="center">Stock</th><th>Created At</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="center muted">No products found</td></tr>'}</tbody><tfoot><tr><td colspan="3"></td><td colspan="1"><strong>Total Items:</strong></td><td><strong>${products.length}</strong></td></tr></tfoot></table>`, `
    .shop-header { margin-bottom: 18px; } .shop-header h1 { font-size: 22px; color: #282828; margin-bottom: 2px; }
    h2 { color: #000; font-size: 16px; margin-bottom: 3px; } .generated { font-size: 10px; margin-bottom: 12px; }
    tbody tr:nth-child(even) { background: #f5f7fa; } tfoot td { background: #f0f0f0; }`);
}

export function salesReportPdfHtml({ shopName, shopAddress, startDate, endDate, sales }: { shopName: string; shopAddress?: string | null; startDate: string; endDate: string; sales: Sale[] }) {
  const totalRevenue = sales.reduce((sum, sale) => sum + numberValue(sale.totalAmount), 0);
  const averageOrder = sales.length ? totalRevenue / sales.length : 0;
  const periodStart = startDate ? formatDate(`${startDate}T00:00:00`) : '-';
  const periodEnd = endDate ? formatDate(`${endDate}T23:59:59`) : '-';
  const rows = sales.map((sale) => `<tr><td>#${escapeHtml(sale.orderId)}</td><td>${escapeHtml(formatDate(sale.createdAt))}</td><td>${escapeHtml(sale.customer?.name || '-')}</td><td>${escapeHtml(sale.staff?.name || '-')}</td><td class="right"><strong>${escapeHtml(formatCurrencyExact(sale.totalAmount))}</strong></td></tr>`).join('');
  return documentShell(`<header class="header"><section><h1>${escapeHtml(shopName || 'Supashop')}</h1>${shopAddress ? `<p>${escapeHtml(shopAddress)}</p>` : ''}</section><section class="right"><h2>SALES REPORT</h2><p>Generated: ${escapeHtml(generatedAt())}</p></section></header><div class="period dash"><strong>Reporting Period:</strong> ${escapeHtml(periodStart)} — ${escapeHtml(periodEnd)}</div><section class="stats"><div><strong>Total Revenue</strong><span>${escapeHtml(formatCurrencyExact(totalRevenue))}</span></div><div><strong>Total Sales</strong><span>${sales.length}</span></div><div><strong>Avg Order Value</strong><span>${escapeHtml(formatCurrencyExact(averageOrder))}</span></div></section><table><thead><tr><th>Order ID</th><th>Date</th><th>Customer</th><th>Staff</th><th class="right">Amount</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="center muted">No sales found in this period</td></tr>'}</tbody></table><footer class="dash">End of Report</footer>`, `
    .header { display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 15px; border-bottom: 2px solid #000; margin-bottom: 18px; }
    .header h1 { text-transform: uppercase; letter-spacing: .04em; font-size: 23px; margin-bottom: 2px; } .header h2 { font-size: 19px; }
    .header p, .period { color: #4b5563; } .period { padding: 9px 0; margin-bottom: 15px; }
    .stats { display: flex; justify-content: space-between; border: 1px solid #ddd; border-radius: 8px; background: #f9fafb; margin: 0 0 20px; padding: 14px 8px; }
    .stats div { flex: 1; text-align: center; padding: 0 10px; } .stats div + div { border-left: 1px solid #d1d5db; }
    .stats strong { display: block; color: #6b7280; font-size: 10px; letter-spacing: .08em; text-transform: uppercase; margin-bottom: 4px; } .stats span { font-size: 18px; font-weight: 700; }
    footer { color: #6b7280; font-size: 11px; margin-top: 28px; padding-top: 12px; text-align: center; }`);
}

export function receiptPdfHtml({ shopName, shopAddress, sale }: { shopName: string; shopAddress?: string | null; sale: Sale }) {
  const itemRows = (sale.saleItems || []).map((item) => {
    const discount = numberValue(item.discountPercent);
    const unit = { quantity: item.quantity, unitMode: item.unitMode, packQuantity: item.packQuantity, packSize: item.packSize, packName: item.packName, packPrice: item.packPrice, price: item.price };
    const subtotal = getSaleLineTotal(unit);
    const total = subtotal - ((subtotal * discount) / 100);
    const unitName = item.unitMode === 'pack' ? (item.packName || 'pack') : 'pc';
    return `<tr><td><strong>${escapeHtml(item.product?.name || 'Product')}</strong>${discount > 0 ? `<br /><span class="discount">Disc: ${discount}%</span>` : ''}</td><td class="center">${escapeHtml(formatSaleQuantity(unit))}</td><td class="right">${escapeHtml(`${getSaleUnitPrice(unit).toLocaleString('en-NG')}/${unitName}`)}</td><td class="right"><strong>${escapeHtml(total.toLocaleString('en-NG'))}</strong></td></tr>`;
  }).join('');
  return documentShell(`<main class="receipt"><header class="center"><h1>${escapeHtml(shopName || 'Supashop')}</h1>${shopAddress ? `<p>${escapeHtml(shopAddress)}</p>` : ''}</header><div class="rule"></div><section class="meta"><div><span>Ord #:</span><span>${escapeHtml(sale.orderId)}</span></div><div><span>Cashier:</span><span>${escapeHtml(sale.staff?.name || '—')}</span></div>${sale.customer ? `<div><span>Cust:</span><span>${escapeHtml(sale.customer.name)}</span></div>` : ''}</section><div class="rule"></div><table><thead><tr><th>Item</th><th class="center">Qty</th><th class="right">Price</th><th class="right">Amt</th></tr></thead><tbody>${itemRows || '<tr><td colspan="4" class="center">No item lines</td></tr>'}</tbody></table><div class="rule"></div><section class="total"><strong>TOTAL</strong><strong>${escapeHtml(formatCurrencyExact(sale.totalAmount))}</strong></section><div class="rule"></div><footer class="center"><p>Thank you for shopping!</p><p>Powered by Supashop</p></footer></main>`, `
    @page { size: 80mm auto; margin: 4mm; } body { font-family: 'Courier New', Courier, monospace; font-size: 10px; padding: 0; } .receipt { width: 72mm; margin: 0 auto; } .receipt h1 { font-size: 18px; text-transform: uppercase; margin-bottom: 2px; } .receipt header p { font-size: 10px; } .rule { border-top: 1px dashed #000; margin: 10px 0; }
    .meta { display: grid; gap: 3px; } .meta div { display: flex; justify-content: space-between; gap: 10px; } .meta span:last-child { text-align: right; } .receipt th, .receipt td { border: 0; padding: 4px 2px; font-size: 9px; } .receipt th { background: transparent; color: #111; border-bottom: 1px dashed #000; } .discount { font-size: 8px; font-style: italic; } .total { display: flex; justify-content: space-between; align-items: center; font-size: 13px; } .receipt footer { font-size: 10px; }`);
}
