import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';

export async function GET(request: NextRequest) {
  const auth = await verifyAuth(request);
  const shopId = getShopId(request);
  if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
  const returns = await prisma.saleReturn.findMany({
    where: { shopId }, orderBy: { createdAt: 'desc' },
    include: { sale: { select: { id: true, orderId: true, customer: { select: { name: true } } } }, items: { include: { product: { select: { name: true } } } } },
  });
  return NextResponse.json({ returns });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAuth(request);
    const shopId = getShopId(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    const { saleId, reason, items } = await request.json();
    if (!saleId || !reason?.trim() || !Array.isArray(items) || !items.length) return NextResponse.json({ error: 'Sale, reason and at least one returned item are required' }, { status: 400 });
    const sale = await prisma.sale.findFirst({ where: { id: saleId, shopId }, include: { saleItems: true } });
    if (!sale) return NextResponse.json({ error: 'Sale not found' }, { status: 404 });
    for (const item of items) {
      const sold = sale.saleItems.find((line) => line.productId === item.productId);
      const reqQty = Math.round(Number(item.quantity) * 1000) / 1000;
      if (!sold || !Number.isFinite(reqQty) || reqQty <= 0 || reqQty > Number(sold.quantity) + 0.0005) {
        return NextResponse.json({ error: 'A return quantity must not exceed the original sold quantity' }, { status: 400 });
      }
    }
    const created = await prisma.saleReturn.create({
      data: { saleId: sale.id, shopId, reason: reason.trim().slice(0, 500), requestedBy: auth.user.id, items: { create: items.map((item: { productId: string; quantity: number; restockable?: boolean }) => ({ productId: item.productId, quantity: item.quantity, restockable: item.restockable !== false })) } },
      include: { items: true },
    });
    return NextResponse.json({ return: created }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to request return' }, { status: 500 });
  }
}
