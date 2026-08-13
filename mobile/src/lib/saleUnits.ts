type Numeric = string | number | null | undefined;

const numeric = (value: Numeric) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export type SaleUnit = {
  quantity: number;
  unitMode?: 'piece' | 'pack' | string | null;
  packQuantity?: number | null;
  packSize?: number | null;
  packName?: string | null;
  packPrice?: Numeric;
  price?: Numeric;
};

export const packSizeFor = (item: Pick<SaleUnit, 'packSize'>) => Math.max(1, Math.floor(numeric(item.packSize)) || 1);

export function formatSaleQuantity(item: SaleUnit) {
  if (item.unitMode === 'pack' && item.packQuantity && item.packSize) {
    const name = item.packName || 'pack';
    const extraPieces = Math.max(0, item.quantity - item.packQuantity * item.packSize);
    return `${item.packQuantity} ${name}${item.packQuantity === 1 ? '' : 's'} × ${item.packSize} pcs${extraPieces ? ` + ${extraPieces} pcs` : ''}`;
  }
  return `${item.quantity} pc${item.quantity === 1 ? '' : 's'}`;
}

export function getSaleUnitPrice(item: SaleUnit) {
  const piecePrice = numeric(item.price);
  return item.unitMode === 'pack' && item.packQuantity && item.packSize
    ? (item.packPrice == null ? piecePrice * item.packSize : numeric(item.packPrice))
    : piecePrice;
}

export function getSaleLineTotal(item: SaleUnit) {
  const piecePrice = numeric(item.price);
  const packagedPieces = item.unitMode === 'pack'
    ? Math.min(item.quantity, (item.packQuantity || 0) * packSizeFor(item))
    : 0;
  const packTotal = item.unitMode === 'pack'
    ? getSaleUnitPrice(item) * (item.packQuantity || 0)
    : piecePrice * packagedPieces;
  return packTotal + piecePrice * (item.quantity - packagedPieces);
}
