import {
  formatSaleQuantity,
  getSaleLineTotal,
  getSaleUnitPrice,
} from '../src/lib/utils/saleUnits';

type Scenario = {
  name: string;
  item: Parameters<typeof getSaleLineTotal>[0];
  quantityLabel: string;
  unitPrice: number;
  total: number;
};

const scenarios: Scenario[] = [
  {
    name: 'ten Coke crates',
    item: { quantity: 120, unitMode: 'pack', packQuantity: 10, packSize: 12, packName: 'crate', packPrice: 5400, price: 500 },
    quantityLabel: '10 crates \u00d7 12 pcs',
    unitPrice: 5400,
    total: 54000,
  },
  {
    name: 'ten crates plus two loose Cokes',
    item: { quantity: 122, unitMode: 'pack', packQuantity: 10, packSize: 12, packName: 'crate', packPrice: 5400, price: 500 },
    quantityLabel: '10 crates \u00d7 12 pcs + 2 pcs',
    unitPrice: 5400,
    total: 55000,
  },
  {
    name: 'retail pieces',
    item: { quantity: 3, unitMode: 'piece', price: 500 },
    quantityLabel: '3 pcs',
    unitPrice: 500,
    total: 1500,
  },
];

for (const scenario of scenarios) {
  const actualLabel = formatSaleQuantity(scenario.item);
  const actualUnitPrice = getSaleUnitPrice(scenario.item);
  const actualTotal = getSaleLineTotal(scenario.item);
  if (actualLabel !== scenario.quantityLabel || actualUnitPrice !== scenario.unitPrice || actualTotal !== scenario.total) {
    throw new Error(`${scenario.name} failed: ${JSON.stringify({ actualLabel, actualUnitPrice, actualTotal })}`);
  }
  console.log(`PASS: ${scenario.name} -> ${actualLabel}; \u20a6${actualUnitPrice.toLocaleString()} each; \u20a6${actualTotal.toLocaleString()} total`);
}
