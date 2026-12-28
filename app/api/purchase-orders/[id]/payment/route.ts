import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await verifyAuth(request);
    if (!authResult.user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const shopId = getShopId(request);
    if (!shopId) {
      return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    }

    const { id } = await params;
    const body = await request.json();
    const { amount, paymentMethod = 'bank_transfer', note, nextDueDate } = body;

    const payAmount = round2(Number(amount));
    if (!Number.isFinite(payAmount) || payAmount <= 0) {
      return NextResponse.json({ error: 'Enter a valid payment amount greater than 0' }, { status: 400 });
    }

    const po = await prisma.purchaseOrder.findFirst({
      where: { id, shopId },
      include: { supplier: { select: { name: true } } },
    });

    if (!po) {
      return NextResponse.json({ error: 'Purchase record not found' }, { status: 404 });
    }

    if (po.status === 'cancelled') {
      return NextResponse.json({ error: 'Cannot record payment on a cancelled purchase' }, { status: 400 });
    }

    const grandTotal = round2(Number(po.totalAmount) + Number(po.transportCost || 0));
    const currentPaid = round2(Number(po.amountPaid || 0));
    const remaining = round2(Math.max(0, grandTotal - currentPaid));

    if (remaining <= 0.01) {
      return NextResponse.json({ error: 'This purchase is already paid in full' }, { status: 400 });
    }

    if (payAmount > remaining + 0.01) {
      return NextResponse.json(
        { error: `Payment (${payAmount.toLocaleString()}) exceeds remaining balance (${remaining.toLocaleString()})` },
        { status: 400 }
      );
    }

    const newAmountPaid = round2(Math.min(grandTotal, currentPaid + payAmount));
    const newBalance = round2(Math.max(0, grandTotal - newAmountPaid));

    const stamp = new Date().toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' });
    const methodLabel = String(paymentMethod || 'bank_transfer').replace('_', ' ');
    const paymentLog = `[${stamp}] Paid ₦${payAmount.toLocaleString()} (${methodLabel})${note?.trim() ? ` — ${note.trim()}` : ''}`;
    const updatedNotes = po.notes ? `${po.notes}\n${paymentLog}` : paymentLog;

    let updatedDueDate = po.dueDate;
    if (newBalance <= 0.01) {
      updatedDueDate = null;
    } else if (nextDueDate) {
      const parsed = new Date(nextDueDate);
      if (!Number.isNaN(parsed.getTime())) updatedDueDate = parsed;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.purchaseOrder.update({
        where: { id: po.id },
        data: {
          amountPaid: newAmountPaid,
          dueDate: updatedDueDate,
          notes: updatedNotes.slice(0, 2000),
        },
        include: {
          supplier: { select: { id: true, name: true, phone: true } },
        },
      });

      await tx.activityLog.create({
        data: {
          shopId,
          staffId: authResult.user!.id,
          action: 'record_purchase_payment',
          details: {
            purchaseOrderId: po.id,
            poNumber: po.poNumber,
            supplierName: po.supplier?.name,
            amountPaidNow: payAmount,
            totalPaid: newAmountPaid,
            remainingBalance: newBalance,
            paymentMethod,
          },
        },
      });

      return saved;
    });

    return NextResponse.json({
      purchaseOrder: {
        ...updated,
        totalAmount: Number(updated.totalAmount),
        transportCost: Number(updated.transportCost || 0),
        amountPaid: Number(updated.amountPaid),
        balanceOwed: newBalance,
      },
      balanceOwed: newBalance,
    });
  } catch (error) {
    console.error('Record purchase payment error:', error);
    return NextResponse.json({ error: 'Failed to record supplier payment' }, { status: 500 });
  }
}
