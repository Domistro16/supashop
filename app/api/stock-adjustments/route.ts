import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';
import { canApproveInventoryChange } from '@server/services/shopAccess.service';
import { recordStockMovement } from '@server/services/inventoryLedger.service';

export async function GET(request: NextRequest) {
  const auth = await verifyAuth(request); const shopId = getShopId(request);
  if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
  return NextResponse.json({ adjustments: await prisma.stockAdjustment.findMany({ where: { shopId }, include: { product: { select: { name: true } } }, orderBy: { createdAt: 'desc' } }) });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAuth(request); const shopId = getShopId(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    const { productId, quantityDelta, reason, notes } = await request.json();
    if (!productId || !Number.isInteger(quantityDelta) || quantityDelta === 0 || !reason?.trim()) return NextResponse.json({ error: 'Product, non-zero whole quantity and reason are required' }, { status: 400 });
    const product = await prisma.product.findFirst({ where: { id: productId, shopId }, select: { id: true } });
    if (!product) return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    const adjustment = await prisma.stockAdjustment.create({ data: { shopId, productId, quantityDelta, reason: reason.trim().slice(0, 160), notes: typeof notes === 'string' ? notes.slice(0, 500) : null, requestedBy: auth.user.id } });
    return NextResponse.json({ adjustment }, { status: 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to request adjustment' }, { status: 500 }); }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await verifyAuth(request); const shopId = getShopId(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    if (!await canApproveInventoryChange(shopId, auth.user.id)) return NextResponse.json({ error: 'Only an owner or manager may approve adjustments' }, { status: 403 });
    const { id, action } = await request.json();
    const adjustment = await prisma.stockAdjustment.findFirst({ where: { id, shopId } });
    if (!adjustment || adjustment.status !== 'requested') return NextResponse.json({ error: 'Pending adjustment not found' }, { status: 404 });
    const updated = await prisma.$transaction(async (tx) => {
      if (action === 'approve') {
        if (adjustment.quantityDelta < 0) {
          const product = await tx.product.findUnique({ where: { id: adjustment.productId }, select: { stock: true } });
          if (!product || product.stock + adjustment.quantityDelta < 0) throw new Error('Adjustment would make stock negative');
        }
        await tx.product.update({ where: { id: adjustment.productId }, data: { stock: { increment: adjustment.quantityDelta } } });
        await recordStockMovement(tx, { shopId, productId: adjustment.productId, quantityDelta: adjustment.quantityDelta, movementType: 'adjustment', referenceType: 'stock_adjustment', referenceId: adjustment.id, createdById: auth.user!.id, notes: adjustment.reason });
      }
      return tx.stockAdjustment.update({ where: { id: adjustment.id }, data: { status: action === 'approve' ? 'approved' : 'rejected', approvedBy: auth.user!.id, approvedAt: new Date() } });
    });
    return NextResponse.json({ adjustment: updated });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to process adjustment' }, { status: 500 }); }
}
