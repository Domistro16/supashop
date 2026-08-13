import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await verifyAuth(request); const shopId = getShopId(request);
  if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
  const { id } = await params;
  const customer = await prisma.customer.findFirst({ where: { id, shopId }, select: { id: true, name: true, phone: true, creditLimit: true, creditDueDays: true, sales: { where: { outstandingBalance: { gt: 0 } }, orderBy: { creditDueDate: 'asc' }, select: { id: true, orderId: true, totalAmount: true, amountPaid: true, outstandingBalance: true, paymentStatus: true, creditDueDate: true, createdAt: true, installments: { orderBy: { createdAt: 'asc' }, select: { id: true, amount: true, paymentMethod: true, createdAt: true } } } } } });
  if (!customer) return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
  const now = new Date(); const aging = { current: 0, days1to30: 0, days31to60: 0, days60plus: 0 };
  for (const sale of customer.sales) {
    const amount = Number(sale.outstandingBalance); const days = sale.creditDueDate ? Math.floor((now.getTime() - sale.creditDueDate.getTime()) / 86_400_000) : 0;
    if (days <= 0) aging.current += amount; else if (days <= 30) aging.days1to30 += amount; else if (days <= 60) aging.days31to60 += amount; else aging.days60plus += amount;
  }
  return NextResponse.json({ customer: { ...customer, creditLimit: Number(customer.creditLimit) }, aging, outstandingBalance: Object.values(aging).reduce((sum, amount) => sum + amount, 0) });
}
