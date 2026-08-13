import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';

export async function GET(request: NextRequest) {
  const auth = await verifyAuth(request); const shopId = getShopId(request);
  if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
  const productId = new URL(request.url).searchParams.get('productId') || undefined;
  const movements = await prisma.stockMovement.findMany({ where: { shopId, ...(productId ? { productId } : {}) }, include: { product: { select: { name: true } } }, orderBy: { createdAt: 'desc' }, take: 250 });
  return NextResponse.json({ movements });
}
