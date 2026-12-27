import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';

type Channel = 'cash' | 'bank_transfer' | 'card';

function channelOf(v?: string | null): Channel {
  if (v === 'bank_transfer' || v === 'transfer') return 'bank_transfer';
  if (v === 'card' || v === 'pos') return 'card';
  return 'cash';
}

function toDayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function GET(request: NextRequest) {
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
      select: { id: true, name: true, address: true },
    });
    if (!access) return NextResponse.json({ error: 'You do not have access to this shop' }, { status: 403 });

    const { searchParams } = new URL(request.url);
    const now = new Date();
    const defaultFrom = new Date(now.getFullYear(), now.getMonth(), 1);
    const defaultTo = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    const fromStr = searchParams.get('from');
    const toStr = searchParams.get('to');
    const start = fromStr ? new Date(`${fromStr}T00:00:00.000`) : defaultFrom;
    const end = toStr ? new Date(`${toStr}T23:59:59.999`) : new Date(defaultTo.getFullYear(), defaultTo.getMonth(), defaultTo.getDate(), 23, 59, 59, 999);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return NextResponse.json({ error: 'Invalid date range' }, { status: 400 });
    }

    const [sales, installments, expenses, returns, purchaseOrders, allOpenDebtors] = await Promise.all([
      prisma.sale.findMany({
        where: { shopId, createdAt: { gte: start, lte: end } },
        orderBy: { createdAt: 'desc' },
        include: {
          staff: { select: { id: true, name: true } },
          customer: { select: { id: true, name: true, phone: true } },
          installments: { select: { id: true } },
          saleItems: {
            include: {
              product: { select: { id: true, name: true, categoryName: true, costPrice: true } },
            },
          },
        },
      }),
      prisma.installment.findMany({
        where: {
          sale: { shopId },
          createdAt: { gte: start, lte: end },
        },
        select: {
          amount: true,
          paymentMethod: true,
          createdAt: true,
        },
      }),
      prisma.expense.findMany({
        where: { shopId, expenseDate: { gte: start, lte: end } },
        orderBy: { expenseDate: 'desc' },
        select: {
          id: true,
          category: true,
          amount: true,
          paymentMethod: true,
          expenseDate: true,
          note: true,
        },
      }),
      prisma.saleReturn.findMany({
        where: {
          shopId,
          status: 'approved',
          createdAt: { gte: start, lte: end },
        },
        select: { refundTotal: true },
      }),
      prisma.purchaseOrder.findMany({
        where: {
          shopId,
          createdAt: { gte: start, lte: end },
          status: { not: 'cancelled' },
        },
        select: { totalAmount: true, amountPaid: true, transportCost: true },
      }),
      prisma.sale.findMany({
        where: { shopId, outstandingBalance: { gt: 0 } },
        select: { outstandingBalance: true, createdAt: true },
      }),
    ]);

    // P&L + Product + Category + Staff aggregations
    let billedSalesTotal = 0;
    let totalDiscounts = 0;
    let totalCogs = 0;
    let unpaidNewCredit = 0;
    let missingCostItems = 0;

    const productMap = new Map<
      string,
      { id: string; name: string; category: string; units: number; revenue: number; cogs: number; profit: number; missingCost: boolean }
    >();
    const categoryMap = new Map<string, { category: string; units: number; revenue: number; profit: number }>();
    const staffMap = new Map<string, { staffId: string; name: string; orders: number; revenue: number; discounts: number }>();
    const dailyMap = new Map<string, { date: string; sales: number; cashIn: number; expenses: number }>();

    const ensureDay = (key: string) => {
      let row = dailyMap.get(key);
      if (!row) {
        row = { date: key, sales: 0, cashIn: 0, expenses: 0 };
        dailyMap.set(key, row);
      }
      return row;
    };

    const cashInByChannel: Record<Channel, number> = { cash: 0, bank_transfer: 0, card: 0 };

    const saleRows = sales.map((sale) => {
      const totalAmt = Number(sale.totalAmount);
      const paidAmt = Number(sale.amountPaid);
      const outstandingAmt = Number(sale.outstandingBalance);
      billedSalesTotal += totalAmt;
      unpaidNewCredit += outstandingAmt;

      const day = ensureDay(toDayKey(sale.createdAt));
      day.sales += totalAmt;

      // Legacy full sale without installment row -> include in cashIn
      if (sale.installments.length === 0 && paidAmt > 0) {
        const ch = channelOf(sale.paymentMethod);
        cashInByChannel[ch] += paidAmt;
        day.cashIn += paidAmt;
      }

      let saleCogs = 0;
      let saleDiscount = 0;

      for (const item of sale.saleItems) {
        const qty = Number(item.quantity);
        const unitCost = Number(item.costPrice) > 0 ? Number(item.costPrice) : Number(item.product?.costPrice || 0);
        const lineCogs = qty * unitCost;
        const rawLine = qty * Number(item.price);
        const discPct = Number(item.discountPercent || 0);
        const lineDiscount = rawLine * (discPct / 100);
        const lineRev = rawLine - lineDiscount;

        saleCogs += lineCogs;
        saleDiscount += lineDiscount;

        if (unitCost === 0) missingCostItems += 1;

        const prodId = item.productId;
        const prodName = item.product?.name || 'Unknown product';
        const catName = item.product?.categoryName || 'Uncategorised';

        const prevProd = productMap.get(prodId) || {
          id: prodId,
          name: prodName,
          category: catName,
          units: 0,
          revenue: 0,
          cogs: 0,
          profit: 0,
          missingCost: false,
        };
        prevProd.units += qty;
        prevProd.revenue += lineRev;
        prevProd.cogs += lineCogs;
        prevProd.profit += lineRev - lineCogs;
        if (unitCost === 0) prevProd.missingCost = true;
        productMap.set(prodId, prevProd);

        const prevCat = categoryMap.get(catName) || { category: catName, units: 0, revenue: 0, profit: 0 };
        prevCat.units += qty;
        prevCat.revenue += lineRev;
        prevCat.profit += lineRev - lineCogs;
        categoryMap.set(catName, prevCat);
      }

      totalCogs += saleCogs;
      totalDiscounts += saleDiscount;

      const staffKey = sale.staff?.id || sale.staffId;
      const staffEntry = staffMap.get(staffKey) || {
        staffId: staffKey,
        name: sale.staff?.name || 'Unknown',
        orders: 0,
        revenue: 0,
        discounts: 0,
      };
      staffEntry.orders += 1;
      staffEntry.revenue += totalAmt;
      staffEntry.discounts += saleDiscount;
      staffMap.set(staffKey, staffEntry);

      return {
        id: sale.id,
        orderId: sale.orderId,
        createdAt: sale.createdAt.toISOString(),
        customerName: sale.customer?.name || 'Walk-in customer',
        staffName: sale.staff?.name || 'Unknown',
        paymentMethod: sale.paymentMethod || 'cash',
        paymentStatus: sale.paymentStatus,
        isOnlineOrder: sale.isOnlineOrder,
        totalAmount: totalAmt,
        amountPaid: paidAmt,
        outstandingBalance: outstandingAmt,
        cogs: saleCogs,
        grossProfit: totalAmt - saleCogs,
      };
    });

    // Cash inflows from installments in period
    for (const inst of installments) {
      const amt = Number(inst.amount);
      const ch = channelOf(inst.paymentMethod);
      cashInByChannel[ch] += amt;
      ensureDay(toDayKey(inst.createdAt)).cashIn += amt;
    }

    // Expenses by category & channel
    const expenseByCategoryMap = new Map<string, number>();
    const expenseByChannel: Record<Channel, number> = { cash: 0, bank_transfer: 0, card: 0 };
    let totalExpenses = 0;

    for (const exp of expenses) {
      const amt = Number(exp.amount);
      totalExpenses += amt;
      expenseByChannel[channelOf(exp.paymentMethod)] += amt;
      expenseByCategoryMap.set(exp.category, (expenseByCategoryMap.get(exp.category) || 0) + amt);
      ensureDay(toDayKey(exp.expenseDate)).expenses += amt;
    }

    const returnsRefunded = returns.reduce((sum, r) => sum + Number(r.refundTotal), 0);
    const supplierPaymentsOut = purchaseOrders.reduce((sum, po) => sum + Number(po.amountPaid) + Number(po.transportCost), 0);

    const netSales = Math.max(0, billedSalesTotal - returnsRefunded);
    const grossProfit = netSales - totalCogs;
    const netProfit = grossProfit - totalExpenses;
    const grossMarginPct = netSales > 0 ? (grossProfit / netSales) * 100 : 0;
    const netMarginPct = netSales > 0 ? (netProfit / netSales) * 100 : 0;

    const totalCashIn = cashInByChannel.cash + cashInByChannel.bank_transfer + cashInByChannel.card;
    const netCashFlow = totalCashIn - totalExpenses - supplierPaymentsOut;

    // Debtor aging buckets
    const aging = { current0to7: 0, days8to14: 0, days15to30: 0, over30: 0, total: 0 };
    for (const d of allOpenDebtors) {
      const bal = Number(d.outstandingBalance);
      const ageDays = Math.floor((Date.now() - d.createdAt.getTime()) / 86400000);
      aging.total += bal;
      if (ageDays <= 7) aging.current0to7 += bal;
      else if (ageDays <= 14) aging.days8to14 += bal;
      else if (ageDays <= 30) aging.days15to30 += bal;
      else aging.over30 += bal;
    }

    return NextResponse.json({
      shop: { name: access.name, address: access.address || '' },
      period: { from: toDayKey(start), to: toDayKey(end) },
      pnl: {
        grossSalesBeforeDiscounts: billedSalesTotal + totalDiscounts,
        discounts: totalDiscounts,
        billedSales: billedSalesTotal,
        returnsRefunded,
        netSales,
        cogs: totalCogs,
        grossProfit,
        grossMarginPct,
        operatingExpenses: totalExpenses,
        netProfit,
        netMarginPct,
        ordersCount: sales.length,
        averageOrderValue: sales.length > 0 ? billedSalesTotal / sales.length : 0,
        unpaidNewCredit,
        missingCostItems,
      },
      cashflow: {
        cashIn: cashInByChannel.cash,
        bankIn: cashInByChannel.bank_transfer,
        cardIn: cashInByChannel.card,
        totalCashIn,
        cashExpenses: expenseByChannel.cash,
        bankExpenses: expenseByChannel.bank_transfer,
        cardExpenses: expenseByChannel.card,
        totalExpenses,
        supplierPaymentsOut,
        netCashFlow,
      },
      expensesByCategory: Array.from(expenseByCategoryMap.entries())
        .map(([category, amount]) => ({ category, amount }))
        .sort((a, b) => b.amount - a.amount),
      dailySeries: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      productPerformance: Array.from(productMap.values())
        .map((p) => ({
          ...p,
          marginPct: p.revenue > 0 ? (p.profit / p.revenue) * 100 : 0,
        }))
        .sort((a, b) => b.profit - a.profit),
      categoryPerformance: Array.from(categoryMap.values())
        .map((c) => ({
          ...c,
          marginPct: c.revenue > 0 ? (c.profit / c.revenue) * 100 : 0,
        }))
        .sort((a, b) => b.revenue - a.revenue),
      staffPerformance: Array.from(staffMap.values())
        .map((s) => ({
          ...s,
          averageOrderValue: s.orders > 0 ? s.revenue / s.orders : 0,
        }))
        .sort((a, b) => b.revenue - a.revenue),
      debtorAging: aging,
      sales: saleRows,
    });
  } catch (error) {
    console.error('Financial report error:', error);
    return NextResponse.json({ error: 'Failed to generate financial report' }, { status: 500 });
  }
}
