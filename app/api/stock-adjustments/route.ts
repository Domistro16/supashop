import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';
import { canApproveInventoryChange } from '@server/services/shopAccess.service';
import { recordStockMovement } from '@server/services/inventoryLedger.service';

export async function GET(request: NextRequest) {
  const auth = await verifyAuth(request);
  const shopId = getShopId(request);
  if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });

  const adjustments = await prisma.stockAdjustment.findMany({
    where: { shopId },
    include: { product: { select: { name: true, unitLabel: true } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  return NextResponse.json({ adjustments });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAuth(request);
    const shopId = getShopId(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });

    const { productId, quantityDelta, reason, notes, autoApprove } = await request.json();
    const rawDelta = Number(quantityDelta);
    const normalizedDelta = Number.isFinite(rawDelta) ? Math.round(rawDelta * 1000) / 1000 : NaN;

    if (!productId || !Number.isFinite(normalizedDelta) || normalizedDelta === 0 || !reason?.trim()) {
      return NextResponse.json(
        { error: 'Product, non-zero quantity (e.g. -2.5 kg), and reason are required' },
        { status: 400 }
      );
    }

    const product = await prisma.product.findFirst({
      where: { id: productId, shopId },
      select: { id: true, name: true, stock: true, unitLabel: true },
    });
    if (!product) return NextResponse.json({ error: 'Product not found' }, { status: 404 });

    const canApprove = Boolean(autoApprove) && (await canApproveInventoryChange(shopId, auth.user.id));

    const adjustment = await prisma.$transaction(async (tx) => {
      if (canApprove && normalizedDelta < 0 && Number(product.stock) + normalizedDelta < -0.0005) {
        throw new Error(
          `Adjustment exceeds available stock (${Number(product.stock)} ${product.unitLabel || 'units'})`
        );
      }

      const created = await tx.stockAdjustment.create({
        data: {
          shopId,
          productId,
          quantityDelta: normalizedDelta,
          reason: reason.trim().slice(0, 160),
          notes: typeof notes === 'string' && notes.trim() ? notes.trim().slice(0, 500) : null,
          requestedBy: auth.user!.id,
          status: canApprove ? 'approved' : 'requested',
          approvedBy: canApprove ? auth.user!.id : null,
          approvedAt: canApprove ? new Date() : null,
        },
        include: { product: { select: { name: true, unitLabel: true } } },
      });

      if (canApprove) {
        await tx.product.update({
          where: { id: product.id },
          data: { stock: { increment: normalizedDelta } },
        });
        await recordStockMovement(tx, {
          shopId,
          productId: product.id,
          quantityDelta: normalizedDelta,
          movementType: 'adjustment',
          referenceType: 'stock_adjustment',
          referenceId: created.id,
          createdById: auth.user!.id,
          notes: `${created.reason}${created.notes ? ` — ${created.notes}` : ''}`,
        });
      }

      return created;
    });

    return NextResponse.json({ adjustment }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unable to record stock adjustment' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await verifyAuth(request);
    const shopId = getShopId(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    if (!(await canApproveInventoryChange(shopId, auth.user.id))) {
      return NextResponse.json({ error: 'Only an owner or manager may approve adjustments' }, { status: 403 });
    }

    const { id, action } = await request.json();
    const adjustment = await prisma.stockAdjustment.findFirst({ where: { id, shopId } });
    if (!adjustment || adjustment.status !== 'requested') {
      return NextResponse.json({ error: 'Pending adjustment not found' }, { status: 404 });
    }

    const delta = Number(adjustment.quantityDelta);

    const updated = await prisma.$transaction(async (tx) => {
      if (action === 'approve') {
        if (delta < 0) {
          const product = await tx.product.findUnique({ where: { id: adjustment.productId }, select: { stock: true } });
          if (!product || Number(product.stock) + delta < -0.0005) {
            throw new Error('Adjustment would make stock negative');
          }
        }
        await tx.product.update({
          where: { id: adjustment.productId },
          data: { stock: { increment: delta } },
        });
        await recordStockMovement(tx, {
          shopId,
          productId: adjustment.productId,
          quantityDelta: delta,
          movementType: 'adjustment',
          referenceType: 'stock_adjustment',
          referenceId: adjustment.id,
          createdById: auth.user!.id,
          notes: adjustment.reason,
        });
      }
      return tx.stockAdjustment.update({
        where: { id: adjustment.id },
        data: {
          status: action === 'approve' ? 'approved' : 'rejected',
          approvedBy: auth.user!.id,
          approvedAt: new Date(),
        },
        include: { product: { select: { name: true, unitLabel: true } } },
      });
    });

    return NextResponse.json({ adjustment: updated });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unable to process adjustment' },
      { status: 500 }
    );
  }
}
