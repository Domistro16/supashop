import units from '../mobile/src/lib/saleUnits.ts';

const { formatSaleQuantity, getSaleLineTotal, getSaleUnitPrice } = units;

const crate = {
  quantity: 120,
  unitMode: 'pack' as const,
  packQuantity: 10,
  packSize: 12,
  packName: 'crate',
  packPrice: 5400,
  price: 500,
};

const result = {
  label: formatSaleQuantity(crate),
  price: getSaleUnitPrice(crate),
  total: getSaleLineTotal(crate),
};

if (result.label !== '10 crates × 12 pcs' || result.price !== 5400 || result.total !== 54000) {
  throw new Error(`Mobile wholesale calculation failed: ${JSON.stringify(result)}`);
}

console.log(`PASS: ${result.label}; ₦${result.price.toLocaleString()} / crate; ₦${result.total.toLocaleString()} total`);
