import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';

const states = ['ready_for_collection', 'packed', 'dispatched', 'delivered', 'collected', 'cancelled'] as const;

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await verifyAuth(request); const shopId = getShopId(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    const { id } = await params; const { status, riderName, deliveryAddress, deliveryRecipient, proofOfDelivery } = await request.json();
    if (!states.includes(status)) return NextResponse.json({ error: 'Invalid fulfilment status' }, { status: 400 });
    const sale = await prisma.sale.findFirst({ where: { id, shopId, isOnlineOrder: true }, include: { stockReservation: true } });
    if (!sale) return NextResponse.json({ error: 'Online order not found' }, { status: 404 });
    if (['packed', 'dispatched', 'delivered', 'collected'].includes(status) && sale.paymentStatus !== 'completed') return NextResponse.json({ error: 'Approve payment before fulfilment' }, { status: 409 });
    const updated = await prisma.$transaction(async (tx) => {
      if (status === 'cancelled' && sale.stockReservation?.status === 'active') {
        await tx.stockReservation.update({ where: { id: sale.stockReservation.id }, data: { status: 'cancelled' } });
      }
      return tx.sale.update({ where: { id }, data: {
      orderStatus: status,
      ...(riderName !== undefined ? { riderName: riderName?.trim().slice(0, 120) || null } : {}),
      ...(deliveryAddress !== undefined ? { deliveryAddress: deliveryAddress?.trim().slice(0, 500) || null } : {}),
      ...(deliveryRecipient !== undefined ? { deliveryRecipient: deliveryRecipient?.trim().slice(0, 160) || null } : {}),
      ...(proofOfDelivery !== undefined ? { proofOfDelivery: proofOfDelivery || null } : {}),
      ...(status === 'dispatched' ? { dispatchedAt: new Date() } : {}),
      ...(status === 'delivered' || status === 'collected' ? { deliveredAt: new Date() } : {}),
      } });
    });
    await prisma.activityLog.create({ data: { shopId, staffId: auth.user.id, action: 'update_fulfilment', details: { saleId: id, status } } });
    return NextResponse.json({ sale: updated });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to update fulfilment' }, { status: 500 }); }
}
