import assert from 'node:assert/strict';
import format from '../mobile/src/lib/format.ts';
import catalogueImport from '../mobile/src/lib/catalogueImport.ts';

const { formatCompactNumber } = format;
const { parseCatalogueCsv } = catalogueImport;

const imported = parseCatalogueCsv([
  'Product Name,Stock,Retail Price,Cost Price,Category,Barcode,Pieces Per Crate,Crate Name,Crate Price',
  'Coca-Cola 50cl,120,500,410,Drinks,COCA-50,12,crate,5400',
  'Invalid product,not-a-number,100,,,,,,',
].join('\n'));

assert.equal(imported.rows.length, 1);
assert.equal(imported.skipped, 1);
assert.deepEqual(imported.rows[0], { name: 'Coca-Cola 50cl', stock: 120, price: 500, costPrice: 410, categoryName: 'Drinks', barcode: 'COCA-50', packSize: 12, packName: 'crate', packPrice: 5400 });
assert.equal(formatCompactNumber(1_000), '1k');
assert.equal(formatCompactNumber(2_500_000), '2.5m');
console.log('PASS: CSV catalogue import preserves retail and crate fields; compact values use k/m.');
