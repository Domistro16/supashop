/** Shared inventory controls used by sales, receiving, returns and adjustments. */

type Db = any;

export type StockRequest = { productId: string; quantity: number | string | { toNumber(): number } };

export async function recordStockMovement(db: Db, input: {
  shopId: string;
  productId: string;
  quantityDelta: number;
  movementType: 'sale' | 'purchase_receipt' | 'return' | 'adjustment' | 'transfer_out' | 'transfer_in';
  referenceType: string;
  referenceId: string;
  createdById?: string | null;
  notes?: string | null;
}) {
  return db.stockMovement.create({ data: input });
}

/** Release expired reservations before using availability for a new order. */
export async function expireReservations(db: Db) {
  await db.stockReservation.updateMany({
    where: { status: 'active', expiresAt: { lte: new Date() } },
    data: { status: 'expired' },
  });
}

export async function getReservedQuantityByProduct(db: Db, productIds: string[], excludeSaleId?: string) {
  await expireReservations(db);
  const rows = await db.stockReservationItem.findMany({
    where: {
      productId: { in: productIds },
      reservation: {
        status: 'active',
        expiresAt: { gt: new Date() },
        ...(excludeSaleId ? { saleId: { not: excludeSaleId } } : {}),
      },
    },
    select: { productId: true, quantity: true },
  });
  return rows.reduce((map: Map<string, number>, row: { productId: string; quantity: unknown }) => {
    map.set(row.productId, (map.get(row.productId) || 0) + Number(row.quantity));
    return map;
  }, new Map<string, number>());
}

/** Throws before stock is changed so callers can return an actionable error. */
export async function assertStockAvailable(db: Db, shopId: string, requests: StockRequest[], excludeSaleId?: string) {
  const grouped = requests.reduce((map, request) => {
    map.set(request.productId, (map.get(request.productId) || 0) + Number(request.quantity));
    return map;
  }, new Map<string, number>());
  const ids = [...grouped.keys()];
  const [products, reserved] = await Promise.all([
    db.product.findMany({ where: { shopId, id: { in: ids } }, select: { id: true, name: true, stock: true, unitLabel: true } }),
    getReservedQuantityByProduct(db, ids, excludeSaleId),
  ]);
  if (products.length !== ids.length) throw new Error('One or more products are unavailable');
  for (const product of products) {
    const requested = grouped.get(product.id) || 0;
    const available = Number(product.stock) - (reserved.get(product.id) || 0);
    if (requested > available + 0.0005) {
      const unit = product.unitLabel || 'units';
      throw new Error(`Insufficient available stock for ${product.name}. Available: ${Math.max(0, Number(available.toFixed(3)))} ${unit}, requested: ${requested} ${unit}`);
    }
  }
}

export async function createStockReservation(db: Db, saleId: string, items: StockRequest[], minutes = 30) {
  const grouped = items.reduce((map, item) => {
    map.set(item.productId, (map.get(item.productId) || 0) + Number(item.quantity));
    return map;
  }, new Map<string, number>());
  return db.stockReservation.create({
    data: {
      saleId,
      expiresAt: new Date(Date.now() + minutes * 60 * 1000),
      items: { create: [...grouped].map(([productId, quantity]) => ({ productId, quantity })) },
    },
  });
}
