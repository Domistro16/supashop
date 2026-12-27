type Numeric = string | number | { toNumber(): number };

const numeric = (value: Numeric | null | undefined) => typeof value === 'object' && value !== null
  ? value.toNumber()
  : Number(value ?? 0);

export type SaleUnitDisplay = {
  quantity: Numeric;
  unitLabel?: string | null;
  unitMode?: string | null;
  packQuantity?: number | null;
  packSize?: number | null;
  packName?: string | null;
  packPrice?: Numeric | null;
};

/** Human-readable packaging for receipts while inventory remains in base units (e.g. kg or pcs). */
export function formatSaleQuantity(item: SaleUnitDisplay): string {
  const qty = numeric(item.quantity);
  const unit = item.unitLabel || 'pc';
  if (item.unitMode === 'pack' && item.packQuantity && item.packSize) {
    const name = item.packName || 'pack';
    const extraPieces = Math.max(0, qty - item.packQuantity * item.packSize);
    return `${item.packQuantity} ${name}${item.packQuantity === 1 ? '' : 's'} × ${item.packSize} ${unit}${extraPieces ? ` + ${extraPieces} ${unit}` : ''}`;
  }
  return unit === 'pc' ? `${qty} pc${qty === 1 ? '' : 's'}` : `${qty} ${unit}`;
}

/** Uses the price snapshot saved on a sale line, including a wholesale pack price. */
export function getSaleLineTotal(item: SaleUnitDisplay & { price?: Numeric; unitCost?: number }): number {
  const qty = numeric(item.quantity);
  const piecePrice = numeric(item.price ?? item.unitCost ?? 0);
  const packagedPieces = item.unitMode === 'pack'
    ? Math.min(qty, (item.packQuantity || 0) * Math.max(1, item.packSize || 1))
    : 0;
  const packTotal = item.unitMode === 'pack' && item.packPrice != null
    ? numeric(item.packPrice) * (item.packQuantity || 0)
    : piecePrice * packagedPieces;
  return packTotal + piecePrice * (qty - packagedPieces);
}

/** Price to show beside a sale line. For a pack sale this is the price of one pack. */
export function getSaleUnitPrice(item: SaleUnitDisplay & { price?: Numeric; unitCost?: number }): number {
  const piecePrice = numeric(item.price ?? item.unitCost ?? 0);
  if (item.unitMode === 'pack' && item.packQuantity && item.packSize) {
    return item.packPrice != null ? numeric(item.packPrice) : piecePrice * item.packSize;
  }
  return piecePrice;
}
