import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth, getShopId } from '@server/middleware/auth';
import { prisma } from '@server/prisma';
import {
  recalculateUploadCounts,
  getUploadWorkspace,
} from '@server/services/bankReconciliation.service';

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAuth(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

    const shopId = getShopId(request);
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });

    const access = await prisma.shop.findFirst({
      where: {
        id: shopId,
        OR: [{ ownerId: auth.user.id }, { staff: { some: { userId: auth.user.id, isActive: true } } }],
      },
      select: { id: true },
    });
    if (!access) return NextResponse.json({ error: 'You do not have access to this shop' }, { status: 403 });

    const body = await request.json();
    const { lineId, action, entityType, entityId, category, note } = body;

    if (!lineId || typeof lineId !== 'string') {
      return NextResponse.json({ error: 'lineId is required' }, { status: 400 });
    }

    const line = await prisma.bankStatementLine.findFirst({
      where: { id: lineId, shopId },
    });
    if (!line) {
      return NextResponse.json({ error: 'Statement line not found' }, { status: 404 });
    }

    const releasePreviousMatch = async () => {
      if (!line.matchedEntityId) return;
      if (line.matchedEntityType === 'installment') {
        await prisma.installment.updateMany({ where: { id: line.matchedEntityId }, data: { reconciledAt: null } });
      } else if (line.matchedEntityType === 'sale') {
        await prisma.sale.updateMany({ where: { id: line.matchedEntityId }, data: { reconciledAt: null } });
      } else if (line.matchedEntityType === 'expense') {
        await prisma.expense.updateMany({ where: { id: line.matchedEntityId }, data: { reconciledAt: null } });
      }
    };

    if (action === 'match') {
      if (!entityType || !entityId) {
        return NextResponse.json({ error: 'entityType and entityId are required' }, { status: 400 });
      }
      await releasePreviousMatch();

      if (entityType === 'installment') {
        await prisma.installment.update({ where: { id: entityId }, data: { reconciledAt: new Date() } });
      } else if (entityType === 'sale') {
        await prisma.sale.update({ where: { id: entityId }, data: { reconciledAt: new Date() } });
      } else if (entityType === 'expense') {
        await prisma.expense.update({ where: { id: entityId }, data: { reconciledAt: new Date() } });
      } else {
        return NextResponse.json({ error: 'Invalid entityType' }, { status: 400 });
      }

      await prisma.bankStatementLine.update({
        where: { id: line.id },
        data: {
          matchStatus: 'matched',
          matchedEntityType: entityType,
          matchedEntityId: entityId,
          matchConfidence: 100,
          matchNote: typeof note === 'string' && note.trim() ? note.trim().slice(0, 200) : 'Manually matched',
        },
      });
    } else if (action === 'unmatch') {
      await releasePreviousMatch();
      await prisma.bankStatementLine.update({
        where: { id: line.id },
        data: {
          matchStatus: 'unmatched',
          matchedEntityType: null,
          matchedEntityId: null,
          matchConfidence: null,
          matchNote: null,
        },
      });
    } else if (action === 'log_expense') {
      if (line.direction !== 'debit') {
        return NextResponse.json({ error: 'Only debit lines can be logged as expenses' }, { status: 400 });
      }
      await releasePreviousMatch();

      const safeCategory = typeof category === 'string' && category.trim() ? category.trim().slice(0, 80) : 'Bank Charges';
      const expense = await prisma.expense.create({
        data: {
          shopId,
          category: safeCategory,
          amount: line.amount,
          paymentMethod: 'bank_transfer',
          reference: line.reference || line.description.slice(0, 100),
          note: typeof note === 'string' && note.trim() ? note.trim().slice(0, 500) : line.description.slice(0, 500),
          paidBy: auth.user.id,
          expenseDate: line.transactionDate,
          reconciledAt: new Date(),
        },
      });

      await prisma.bankStatementLine.update({
        where: { id: line.id },
        data: {
          matchStatus: 'expense_logged',
          matchedEntityType: 'expense',
          matchedEntityId: expense.id,
          matchConfidence: 100,
          matchNote: `Logged as ${safeCategory} expense`,
        },
      });
    } else if (action === 'flag') {
      await prisma.bankStatementLine.update({
        where: { id: line.id },
        data: {
          matchStatus: 'flagged',
          matchNote: typeof note === 'string' && note.trim() ? note.trim().slice(0, 300) : 'Flagged for review',
        },
      });
    } else if (action === 'ignore') {
      await releasePreviousMatch();
      await prisma.bankStatementLine.update({
        where: { id: line.id },
        data: {
          matchStatus: 'ignored',
          matchedEntityType: null,
          matchedEntityId: null,
          matchConfidence: null,
          matchNote: typeof note === 'string' && note.trim() ? note.trim().slice(0, 200) : 'Ignored (non-operating)',
        },
      });
    } else {
      return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
    }

    await recalculateUploadCounts(line.uploadId);
    const workspace = await getUploadWorkspace(shopId, line.uploadId);

    return NextResponse.json(workspace);
  } catch (error) {
    console.error('Bank match action error:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Failed to update line' }, { status: 500 });
  }
}
