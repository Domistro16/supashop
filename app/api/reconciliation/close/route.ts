import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth, getShopId } from '@server/middleware/auth';
import { prisma } from '@server/prisma';
import { buildDailyReconciliation } from '@server/services/dailyReconciliation.service';

async function checkShopAccess(shopId: string, userId: string) {
  return prisma.shop.findFirst({
    where: {
      id: shopId,
      OR: [{ ownerId: userId }, { staff: { some: { userId, isActive: true } } }],
    },
    select: { id: true },
  });
}

export async function GET(request: NextRequest) {
  try {
    const auth = await verifyAuth(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

    const shopId = getShopId(request);
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });

    if (!(await checkShopAccess(shopId, auth.user.id))) {
      return NextResponse.json({ error: 'You do not have access to this shop' }, { status: 403 });
    }

    const records = await prisma.dailyReconciliationRecord.findMany({
      where: { shopId },
      orderBy: { reconciliationDate: 'desc' },
      take: 60,
      include: {
        closedBy: { select: { id: true, name: true } },
      },
    });

    return NextResponse.json({ records });
  } catch (error) {
    console.error('Get daily close history error:', error);
    return NextResponse.json({ error: 'Failed to load reconciliation history' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAuth(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

    const shopId = getShopId(request);
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });

    if (!(await checkShopAccess(shopId, auth.user.id))) {
      return NextResponse.json({ error: 'You do not have access to this shop' }, { status: 403 });
    }

    const body = await request.json();
    const date = typeof body.date === 'string' ? body.date : undefined;
    const openingFloat = body.openingFloat !== undefined && body.openingFloat !== '' ? Number(body.openingFloat) : 0;
    const countedCash = body.countedCash !== undefined && body.countedCash !== '' ? Number(body.countedCash) : undefined;
    const notes = typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim().slice(0, 1000) : null;
    const status = body.status === 'draft' ? 'draft' : 'closed';

    if (!Number.isFinite(openingFloat) || openingFloat < 0) {
      return NextResponse.json({ error: 'Opening float must be a non-negative number' }, { status: 400 });
    }
    if (countedCash !== undefined && (!Number.isFinite(countedCash) || countedCash < 0)) {
      return NextResponse.json({ error: 'Counted cash must be a non-negative number' }, { status: 400 });
    }

    const report = await buildDailyReconciliation(shopId, { date, openingFloat, countedCash });
    const m = report.metrics;

    const record = await prisma.dailyReconciliationRecord.upsert({
      where: {
        shopId_reconciliationDate: {
          shopId,
          reconciliationDate: report.date,
        },
      },
      create: {
        shopId,
        reconciliationDate: report.date,
        openingFloat: m.openingFloat,
        salesTotal: m.salesTotal,
        cashReceived: m.cashReceived,
        bankReceived: m.bankReceived,
        cardReceived: m.cardReceived,
        cashExpenses: m.cashExpenses,
        bankExpenses: m.bankExpenses + m.cardExpenses,
        expectedCash: m.expectedCash,
        countedCash: m.countedCash ?? null,
        cashVariance: m.cashVariance ?? null,
        notes,
        status,
        closedById: auth.user.id,
        closedAt: status === 'closed' ? new Date() : null,
      },
      update: {
        openingFloat: m.openingFloat,
        salesTotal: m.salesTotal,
        cashReceived: m.cashReceived,
        bankReceived: m.bankReceived,
        cardReceived: m.cardReceived,
        cashExpenses: m.cashExpenses,
        bankExpenses: m.bankExpenses + m.cardExpenses,
        expectedCash: m.expectedCash,
        countedCash: m.countedCash ?? null,
        cashVariance: m.cashVariance ?? null,
        notes,
        status,
        closedById: auth.user.id,
        closedAt: status === 'closed' ? new Date() : null,
      },
      include: {
        closedBy: { select: { id: true, name: true } },
      },
    });

    await prisma.activityLog.create({
      data: {
        shopId,
        staffId: auth.user.id,
        action: 'daily_reconciliation_close',
        details: {
          date: report.date,
          expectedCash: m.expectedCash,
          countedCash: m.countedCash ?? null,
          cashVariance: m.cashVariance ?? null,
          status,
        },
      },
    });

    return NextResponse.json({ record, reconciliation: report });
  } catch (error) {
    console.error('Save daily close error:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Failed to save daily close' }, { status: 500 });
  }
}
