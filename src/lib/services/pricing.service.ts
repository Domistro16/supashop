type Db = any;

export type SalePricingInput = {
  productId: string;
  quantity: number;
  productUnitId?: string;
  unitQuantity?: number;
  unitMode?: 'piece' | 'pack';
  packQuantity?: number;
  discountPercent?: number;
};

export type PricedSaleLine = {
  productId: string;
  productUnitId: string | null;
  quantity: number;
  price: number;
  costPrice: number;
  discountPercent: number;
  unitMode: 'piece' | 'pack';
  packQuantity: number | null;
  packSize: number | null;
  packName: string | null;
  packPrice: number | null;
  lineTotal: number;
};

/** Price precedence: customer list, quantity tier, configured unit price, legacy product price. */
export async function priceSaleLines(db: Db, shopId: string, customerId: string | null | undefined, inputs: SalePricingInput[]) {
  const productIds = [...new Set(inputs.map((item) => item.productId))];
  const customer = customerId
    ? await db.customer.findFirst({ where: { id: customerId, shopId }, select: { priceListId: true } })
    : null;
  const products = await db.product.findMany({
    where: { shopId, id: { in: productIds } },
    include: {
      units: { include: { priceTiers: true, priceListPrices: customer?.priceListId ? { where: { priceListId: customer.priceListId } } : false } },
    },
  });
  if (products.length !== productIds.length) throw new Error('One or more products are unavailable');

  return inputs.map((input) => {
    const product = products.find((candidate: { id: string }) => candidate.id === input.productId)!;
    const discountPercent = Math.max(0, Math.min(100, Number(input.discountPercent || 0)));
    const selectedUnit = input.productUnitId ? product.units.find((unit: { id: string }) => unit.id === input.productUnitId) : null;
    if (input.productUnitId && !selectedUnit) throw new Error(`Selected unit is not available for ${product.name}`);

    if (selectedUnit) {
      const units = Math.floor(Number(input.unitQuantity ?? input.packQuantity ?? 0));
      if (units < selectedUnit.minimumOrderQty || units % selectedUnit.orderMultiple !== 0) {
        throw new Error(`${product.name} must be ordered in multiples of ${selectedUnit.orderMultiple} ${selectedUnit.name}`);
      }
      const tier = selectedUnit.priceTiers
        .filter((candidate: { minQuantity: number; maxQuantity: number | null }) => units >= candidate.minQuantity && (candidate.maxQuantity == null || units <= candidate.maxQuantity))
        .sort((a: { minQuantity: number }, b: { minQuantity: number }) => b.minQuantity - a.minQuantity)[0];
      const listPrice = selectedUnit.priceListPrices[0];
      const unitPrice = Number(listPrice?.price ?? tier?.price ?? selectedUnit.sellingPrice);
      const quantity = units * selectedUnit.conversionFactor;
      return {
        productId: product.id, productUnitId: selectedUnit.id, quantity, price: Number(product.price), costPrice: Number(product.costPrice || 0), discountPercent,
        unitMode: selectedUnit.conversionFactor > 1 ? 'pack' as const : 'piece' as const,
        packQuantity: selectedUnit.conversionFactor > 1 ? units : null,
        packSize: selectedUnit.conversionFactor > 1 ? selectedUnit.conversionFactor : null,
        packName: selectedUnit.conversionFactor > 1 ? selectedUnit.name : null,
        packPrice: selectedUnit.conversionFactor > 1 ? unitPrice : null,
        lineTotal: unitPrice * units * (1 - discountPercent / 100),
      };
    }

    const rawQuantity = Number(input.quantity);
    const quantity = Number.isFinite(rawQuantity) ? Math.round(rawQuantity * 1000) / 1000 : NaN;
    if (!Number.isFinite(quantity) || quantity <= 0) throw new Error('Every item needs a positive quantity');
    const packs = Math.floor(Number(input.packQuantity || 0));
    const isPack = input.unitMode === 'pack' && packs > 0 && quantity >= packs * Math.max(1, product.packSize);
    const packSize = Math.max(1, product.packSize);
    const packPrice = product.packPrice == null ? Number(product.price) * packSize : Number(product.packPrice);
    const gross = isPack ? packs * packPrice + (quantity - packs * packSize) * Number(product.price) : quantity * Number(product.price);
    return {
      productId: product.id, productUnitId: null, quantity, price: Number(product.price), costPrice: Number(product.costPrice || 0), discountPercent,
      unitMode: isPack ? 'pack' as const : 'piece' as const,
      packQuantity: isPack ? packs : null, packSize: isPack ? packSize : null,
      packName: isPack ? product.packName : null, packPrice: isPack ? packPrice : null,
      lineTotal: Math.round(gross * (1 - discountPercent / 100) * 100) / 100,
    };
  });
}
