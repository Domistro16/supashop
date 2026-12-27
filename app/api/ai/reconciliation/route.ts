import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth, getShopId } from '@server/middleware/auth';
import { prisma } from '@server/prisma';
import { buildDailyReconciliation } from '@server/services/dailyReconciliation.service';

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAuth(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

    const shopId = getShopId(request);
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    const access = await prisma.shop.findFirst({
      where: { id: shopId, OR: [{ ownerId: auth.user.id }, { staff: { some: { userId: auth.user.id, isActive: true } } }] },
      select: { id: true },
    });
    if (!access) return NextResponse.json({ error: 'You do not have access to this shop' }, { status: 403 });

    const body = await request.json().catch(() => ({}));
    const date = typeof body.date === 'string' ? body.date : undefined;
    const openingFloat = body.openingFloat === undefined || body.openingFloat === '' ? undefined : Number(body.openingFloat);
    if (openingFloat !== undefined && (!Number.isFinite(openingFloat) || openingFloat < 0)) {
      return NextResponse.json({ error: 'Opening float must be a positive number' }, { status: 400 });
    }
    const countedCash = body.countedCash === undefined || body.countedCash === '' ? undefined : Number(body.countedCash);
    if (countedCash !== undefined && (!Number.isFinite(countedCash) || countedCash < 0)) {
      return NextResponse.json({ error: 'Counted cash must be a positive number' }, { status: 400 });
    }
    const stockCounts = Array.isArray(body.stockCounts)
      ? body.stockCounts.slice(0, 50).flatMap((item: unknown) => {
        if (!item || typeof item !== 'object') return [];
        const value = item as { productId?: unknown; actualStock?: unknown };
        const actualStock = Number(value.actualStock);
        return typeof value.productId === 'string' && Number.isFinite(actualStock) && actualStock >= 0
          ? [{ productId: value.productId, actualStock }]
          : [];
      })
      : [];

    const includeAi = Boolean(body.includeAi);
    const includeHistory = Boolean(body.includeHistory);

    const [reconciliation, history] = await Promise.all([
      buildDailyReconciliation(shopId, { date, openingFloat, countedCash, stockCounts, includeAi }),
      includeHistory
        ? prisma.dailyReconciliationRecord.findMany({
            where: { shopId },
            orderBy: { reconciliationDate: 'desc' },
            take: 60,
            include: { closedBy: { select: { id: true, name: true } } },
          }).catch(() => [])
        : Promise.resolve(undefined),
    ]);

    return NextResponse.json(
      includeHistory ? { ...reconciliation, history } : reconciliation
    );
  } catch (error) {
    console.error('Daily reconciliation error:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to prepare daily reconciliation' }, { status: 500 });
  }
}
