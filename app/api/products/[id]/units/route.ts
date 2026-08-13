import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await verifyAuth(request); const shopId = getShopId(request);
  if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
  const { id } = await params;
  const product = await prisma.product.findFirst({ where: { id, shopId }, include: { units: { include: { priceTiers: true, priceListPrices: true }, orderBy: { conversionFactor: 'asc' } } } });
  if (!product) return NextResponse.json({ error: 'Product not found' }, { status: 404 });
  return NextResponse.json({ units: product.units });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await verifyAuth(request); const shopId = getShopId(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    const { id } = await params; const { name, conversionFactor, sellingPrice, purchaseCost, sku, barcode, minimumOrderQty = 1, orderMultiple = 1, tiers = [] } = await request.json();
    const product = await prisma.product.findFirst({ where: { id, shopId }, select: { id: true } });
    if (!product || !name?.trim() || !Number.isInteger(Number(conversionFactor)) || Number(conversionFactor) < 1 || Number(sellingPrice) <= 0) return NextResponse.json({ error: 'Unit name, conversion factor and selling price are required' }, { status: 400 });
    const unit = await prisma.productUnit.create({ data: { productId: id, name: name.trim().slice(0, 40), conversionFactor: Number(conversionFactor), sellingPrice: Number(sellingPrice), purchaseCost: purchaseCost == null ? null : Number(purchaseCost), sku: sku || null, barcode: barcode || null, minimumOrderQty: Math.max(1, Number(minimumOrderQty) || 1), orderMultiple: Math.max(1, Number(orderMultiple) || 1), priceTiers: { create: (Array.isArray(tiers) ? tiers : []).filter((tier) => Number.isInteger(Number(tier.minQuantity)) && Number(tier.minQuantity) > 0 && Number(tier.price) > 0).map((tier) => ({ minQuantity: Number(tier.minQuantity), maxQuantity: tier.maxQuantity == null || tier.maxQuantity === '' ? null : Number(tier.maxQuantity), price: Number(tier.price) })) } }, include: { priceTiers: true } });
    return NextResponse.json({ unit }, { status: 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to create unit' }, { status: 500 }); }
}
