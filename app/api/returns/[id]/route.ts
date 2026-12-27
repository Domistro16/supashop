import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';
import { canApproveInventoryChange } from '@server/services/shopAccess.service';
import { recordStockMovement } from '@server/services/inventoryLedger.service';

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await verifyAuth(request); const shopId = getShopId(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    if (!await canApproveInventoryChange(shopId, auth.user.id)) return NextResponse.json({ error: 'Only an owner or manager may approve returns' }, { status: 403 });
    const { id } = await params; const { action } = await request.json();
    if (!['approve', 'reject'].includes(action)) return NextResponse.json({ error: 'action must be approve or reject' }, { status: 400 });
    const saleReturn = await prisma.saleReturn.findFirst({ where: { id, shopId }, include: { items: true, sale: { include: { saleItems: true } } } });
    if (!saleReturn) return NextResponse.json({ error: 'Return not found' }, { status: 404 });
    if (saleReturn.status !== 'requested') return NextResponse.json({ error: `Return is already ${saleReturn.status}` }, { status: 409 });
    if (action === 'reject') {
      const updated = await prisma.saleReturn.update({ where: { id }, data: { status: 'rejected', approvedBy: auth.user.id, approvedAt: new Date() } });
      return NextResponse.json({ return: updated });
    }
    const updated = await prisma.$transaction(async (tx) => {
      let refundTotal = 0;
      for (const item of saleReturn.items) {
        const original = saleReturn.sale.saleItems.find((line) => line.productId === item.productId)!;
        const perPiece = original.unitMode === 'pack' && original.packPrice && original.packSize
          ? Number(original.packPrice) / original.packSize : Number(original.price);
        const qty = Number(item.quantity);
        refundTotal += perPiece * qty * (1 - Number(original.discountPercent || 0) / 100);
        if (item.restockable) {
          await tx.product.update({ where: { id: item.productId }, data: { stock: { increment: qty } } });
          await recordStockMovement(tx, { shopId, productId: item.productId, quantityDelta: qty, movementType: 'return', referenceType: 'sale_return', referenceId: saleReturn.id, createdById: auth.user!.id, notes: saleReturn.reason });
        }
      }
      return tx.saleReturn.update({ where: { id }, data: { status: 'approved', approvedBy: auth.user!.id, approvedAt: new Date(), refundTotal: Math.round(refundTotal * 100) / 100 }, include: { items: true } });
    });
    return NextResponse.json({ return: updated });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to approve return' }, { status: 500 });
  }
}
