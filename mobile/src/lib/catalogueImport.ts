export type CatalogueImportRow = {
  name: string;
  stock: number;
  price: number;
  costPrice?: number;
  categoryName?: string;
  barcode?: string;
  packSize?: number;
  packName?: string;
  packPrice?: number;
};
export type CatalogueMapping = Partial<Record<keyof CatalogueImportRow, string>>;

const columnAliases: Record<keyof CatalogueImportRow, string[]> = {
  name: ['name', 'product', 'product name', 'item', 'item name'],
  stock: ['stock', 'quantity', 'qty', 'inventory', 'pieces'],
  price: ['price', 'retail price', 'selling price', 'unit price'],
  costPrice: ['cost price', 'cost', 'buying price', 'purchase price'],
  categoryName: ['category', 'category name'],
  barcode: ['barcode', 'sku', 'product code'],
  packSize: ['pack size', 'pieces per pack', 'pieces per crate', 'units per pack', 'crate size'],
  packName: ['pack name', 'unit name', 'wholesale unit', 'crate name'],
  packPrice: ['pack price', 'crate price', 'wholesale price'],
};

const clean = (value: string) => value.trim().toLowerCase().replace(/[\s_-]+/g, ' ');
const number = (value: string | undefined) => Number(String(value || '').replace(/[₦,\s]/g, ''));

/** Handles CSV exports from POS/catalogue tools, including quoted commas. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = []; let value = ''; let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]; const next = text[index + 1];
    if (char === '"' && quoted && next === '"') { value += '"'; index += 1; continue; }
    if (char === '"') { quoted = !quoted; continue; }
    if (char === ',' && !quoted) { row.push(value.trim()); value = ''; continue; }
    if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && next === '\n') index += 1;
      row.push(value.trim()); value = '';
      if (row.some(Boolean)) rows.push(row);
      row = [];
      continue;
    }
    value += char;
  }
  row.push(value.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

export function parseCatalogueCsv(text: string, mapping: CatalogueMapping = {}): { rows: CatalogueImportRow[]; skipped: number } {
  const rows = parseCsv(text);
  if (rows.length < 2) return { rows: [], skipped: Math.max(0, rows.length - 1) };
  const header = rows[0].map(clean);
  const column = (field: keyof CatalogueImportRow) => {
    const mapped = mapping[field] ? header.indexOf(clean(mapping[field]!)) : -1;
    return mapped >= 0 ? mapped : header.findIndex((value) => columnAliases[field].includes(value));
  };
  const get = (record: string[], field: keyof CatalogueImportRow) => {
    const index = column(field);
    return index >= 0 ? record[index]?.trim() : undefined;
  };
  const imported: CatalogueImportRow[] = []; let skipped = 0;
  rows.slice(1).forEach((record) => {
    const name = get(record, 'name') || ''; const stock = number(get(record, 'stock')); const price = number(get(record, 'price'));
    if (!name || !Number.isInteger(stock) || stock < 0 || !Number.isFinite(price) || price <= 0) { skipped += 1; return; }
    const costPrice = number(get(record, 'costPrice')); const packSize = number(get(record, 'packSize')); const packPrice = number(get(record, 'packPrice'));
    imported.push({ name, stock, price, ...(Number.isFinite(costPrice) && costPrice > 0 ? { costPrice } : {}), ...(get(record, 'categoryName') ? { categoryName: get(record, 'categoryName') } : {}), ...(get(record, 'barcode') ? { barcode: get(record, 'barcode') } : {}), ...(Number.isInteger(packSize) && packSize > 1 ? { packSize } : {}), ...(get(record, 'packName') ? { packName: get(record, 'packName') } : {}), ...(Number.isFinite(packPrice) && packPrice > 0 && packSize > 1 ? { packPrice } : {}) });
  });
  return { rows: imported, skipped };
}
