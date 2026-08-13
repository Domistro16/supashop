import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';

export async function GET(request: NextRequest) {
  const auth = await verifyAuth(request); const shopId = getShopId(request);
  if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
  return NextResponse.json({ priceLists: await prisma.priceList.findMany({ where: { shopId }, include: { prices: { include: { productUnit: { include: { product: { select: { name: true } } } } } }, _count: { select: { customers: true } } } }) });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAuth(request); const shopId = getShopId(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    const { name, isDefault = false, prices = [] } = await request.json();
    if (!name?.trim()) return NextResponse.json({ error: 'Price-list name is required' }, { status: 400 });
    if (isDefault) await prisma.priceList.updateMany({ where: { shopId, isDefault: true }, data: { isDefault: false } });
    const list = await prisma.priceList.create({ data: { shopId, name: name.trim().slice(0, 80), isDefault, prices: { create: (Array.isArray(prices) ? prices : []).filter((price) => price.productUnitId && Number(price.price) > 0).map((price) => ({ productUnitId: price.productUnitId, price: Number(price.price) })) } }, include: { prices: true } });
    return NextResponse.json({ priceList: list }, { status: 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to create price list' }, { status: 500 }); }
}
