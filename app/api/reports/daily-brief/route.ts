import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';

const fmt = (n: number) =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n);

const fmtQty = (n: number) => {
  const rounded = Math.round(n * 1000) / 1000;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
};

function parseDateBounds(dateStr?: string | null) {
  const base = dateStr ? new Date(`${dateStr}T00:00:00.000`) : new Date();
  if (Number.isNaN(base.getTime())) throw new Error('Invalid date format (use YYYY-MM-DD)');
  const start = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const yStart = new Date(start);
  yStart.setDate(yStart.getDate() - 1);
  const key = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
  return { start, end, yStart, key };
}

export async function GET(request: NextRequest) {
  try {
    const auth = await verifyAuth(request);
    if (!auth.user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

    const shopId = getShopId(request);
    if (!shopId) return NextResponse.json({ error: 'Shop context required' }, { status: 400 });

    const shop = await prisma.shop.findFirst({
      where: {
        id: shopId,
        OR: [{ ownerId: auth.user.id }, { staff: { some: { userId: auth.user.id, isActive: true } } }],
      },
      select: { id: true, name: true, address: true },
    });
    if (!shop) return NextResponse.json({ error: 'You do not have access to this shop' }, { status: 403 });

    const { searchParams } = new URL(request.url);
    const { start, end, yStart, key } = parseDateBounds(searchParams.get('date'));
    const yKey = `${yStart.getFullYear()}-${String(yStart.getMonth() + 1).padStart(2, '0')}-${String(yStart.getDate()).padStart(2, '0')}`;

    const [
      products,
      todaySales,
      todayInstallments,
      todayExpenses,
      todayAdjustments,
      todayMovements,
      openDebtorSales,
      yesterdaySales,
      yesterdayClose,
      todayClose,
    ] = await Promise.all([
      prisma.product.findMany({
        where: { shopId },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          categoryName: true,
          stock: true,
          unitLabel: true,
          price: true,
          costPrice: true,
        },
      }),
      prisma.sale.findMany({
        where: { shopId, createdAt: { gte: start, lt: end } },
        orderBy: { createdAt: 'asc' },
        include: {
          customer: { select: { id: true, name: true, phone: true } },
          installments: { select: { id: true } },
          saleItems: {
            include: {
              product: { select: { id: true, name: true, unitLabel: true, costPrice: true } },
            },
          },
        },
      }),
      prisma.installment.findMany({
        where: { sale: { shopId }, createdAt: { gte: start, lt: end } },
        include: {
          sale: { select: { id: true, orderId: true, createdAt: true, customer: { select: { name: true } } } },
        },
      }),
      prisma.expense.findMany({
        where: { shopId, expenseDate: { gte: start, lt: end } },
        orderBy: { expenseDate: 'asc' },
        select: { id: true, category: true, amount: true, paymentMethod: true, note: true },
      }),
      prisma.stockAdjustment.findMany({
        where: { shopId, createdAt: { gte: start, lt: end } },
        orderBy: { createdAt: 'desc' },
        include: { product: { select: { name: true, unitLabel: true } } },
      }),
      prisma.stockMovement.findMany({
        where: { shopId, createdAt: { gte: start } },
        select: { productId: true, quantityDelta: true, movementType: true, createdAt: true },
      }),
      prisma.sale.findMany({
        where: { shopId, outstandingBalance: { gt: 0 } },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          orderId: true,
          totalAmount: true,
          outstandingBalance: true,
          createdAt: true,
          creditDueDate: true,
          customer: { select: { id: true, name: true, phone: true } },
        },
      }),
      prisma.sale.aggregate({
        where: { shopId, createdAt: { gte: yStart, lt: start } },
        _sum: { totalAmount: true, amountPaid: true },
        _count: { id: true },
      }),
      prisma.dailyReconciliationRecord.findUnique({
        where: { shopId_reconciliationDate: { shopId, reconciliationDate: yKey } },
      }).catch(() => null),
      prisma.dailyReconciliationRecord.findUnique({
        where: { shopId_reconciliationDate: { shopId, reconciliationDate: key } },
      }).catch(() => null),
    ]);

    // Calculate net movements since `start` to reconstruct Opening Stock accurately
    const soldTodayMap = new Map<string, number>();
    const adjustedTodayMap = new Map<string, number>();
    const netSinceStartMap = new Map<string, number>();

    for (const mv of todayMovements) {
      const delta = Number(mv.quantityDelta);
      netSinceStartMap.set(mv.productId, (netSinceStartMap.get(mv.productId) || 0) + delta);
      if (mv.createdAt < end && mv.movementType === 'adjustment') {
        adjustedTodayMap.set(mv.productId, (adjustedTodayMap.get(mv.productId) || 0) + delta);
      }
    }

    // Aggregate today's sales & company deliveries
    let totalSuppliedValue = 0;
    let totalKgSupplied = 0;
    let totalUnitsSupplied = 0;
    let newCreditIssuedToday = 0;
    let totalCogsToday = 0;
    let cashIn = 0;
    let bankIn = 0;
    let cardIn = 0;
    let debtCollectionsFromPriorDays = 0;

    const companyMap = new Map<
      string,
      {
        customerId: string | null;
        name: string;
        phone: string | null;
        ordersCount: number;
        totalBilled: number;
        amountPaid: number;
        balanceOwed: number;
        items: string[];
      }
    >();

    for (const sale of todaySales) {
      const total = Number(sale.totalAmount);
      const paid = Number(sale.amountPaid);
      const balance = Number(sale.outstandingBalance);
      totalSuppliedValue += total;
      newCreditIssuedToday += balance;

      if (sale.installments.length === 0 && paid > 0) {
        if (sale.paymentMethod === 'bank_transfer') bankIn += paid;
        else if (sale.paymentMethod === 'card') cardIn += paid;
        else cashIn += paid;
      }

      const custKey = sale.customer?.id || `walkin-${sale.id}`;
      const existing = companyMap.get(custKey) || {
        customerId: sale.customer?.id || null,
        name: sale.customer?.name || 'Walk-in / Cash Buyer',
        phone: sale.customer?.phone || null,
        ordersCount: 0,
        totalBilled: 0,
        amountPaid: 0,
        balanceOwed: 0,
        items: [],
      };
      existing.ordersCount += 1;
      existing.totalBilled += total;
      existing.amountPaid += paid;
      existing.balanceOwed += balance;

      for (const item of sale.saleItems) {
        const qty = Number(item.quantity);
        const unit = item.product?.unitLabel || 'pcs';
        const cost = Number(item.costPrice) > 0 ? Number(item.costPrice) : Number(item.product?.costPrice || 0);
        totalCogsToday += qty * cost;
        soldTodayMap.set(item.productId, (soldTodayMap.get(item.productId) || 0) + qty);
        totalUnitsSupplied += qty;
        if (unit.toLowerCase() === 'kg') totalKgSupplied += qty;
        existing.items.push(`${fmtQty(qty)} ${unit} ${item.product?.name || 'Item'}`);
      }

      companyMap.set(custKey, existing);
    }

    // Installment payments received today (including corporate debt repayments!)
    for (const inst of todayInstallments) {
      const amt = Number(inst.amount);
      if (inst.paymentMethod === 'bank_transfer') bankIn += amt;
      else if (inst.paymentMethod === 'card') cardIn += amt;
      else cashIn += amt;

      if (inst.sale.createdAt < start) {
        debtCollectionsFromPriorDays += amt;
      }
    }

    // Expenses
    let cashExpenses = 0;
    let bankExpenses = 0;
    for (const exp of todayExpenses) {
      const amt = Number(exp.amount);
      if (exp.paymentMethod === 'cash') cashExpenses += amt;
      else bankExpenses += amt;
    }
    const totalExpenses = cashExpenses + bankExpenses;

    // Companies currently owing (Accounts Receivable)
    const debtorsMap = new Map<
      string,
      {
        customerId: string | null;
        name: string;
        phone: string | null;
        totalOwed: number;
        unpaidOrdersCount: number;
        oldestUnpaidDays: number;
      }
    >();

    for (const s of openDebtorSales) {
      const bal = Number(s.outstandingBalance);
      const ageDays = Math.max(0, Math.floor((Date.now() - s.createdAt.getTime()) / 86_400_000));
      const keyId = s.customer?.id || '__walkin__';
      const cur = debtorsMap.get(keyId) || {
        customerId: s.customer?.id || null,
        name: s.customer?.name || 'Walk-in / Unassigned',
        phone: s.customer?.phone || null,
        totalOwed: 0,
        unpaidOrdersCount: 0,
        oldestUnpaidDays: 0,
      };
      cur.totalOwed += bal;
      cur.unpaidOrdersCount += 1;
      cur.oldestUnpaidDays = Math.max(cur.oldestUnpaidDays, ageDays);
      debtorsMap.set(keyId, cur);
    }

    const companiesOwing = Array.from(debtorsMap.values()).sort((a, b) => b.totalOwed - a.totalOwed);
    const totalReceivables = companiesOwing.reduce((s, c) => s + c.totalOwed, 0);

    // Stock snapshots (Opening & Closing)
    let totalOpeningKg = 0;
    let totalClosingKg = 0;
    let totalClosingCostValue = 0;
    let totalClosingRetailValue = 0;

    const stockRows = products.map((p) => {
      const currentClosing = Number(p.stock);
      const soldToday = soldTodayMap.get(p.id) || 0;
      const adjustedToday = adjustedTodayMap.get(p.id) || 0;
      const netSinceStart = netSinceStartMap.get(p.id);
      const opening =
        netSinceStart !== undefined
          ? Math.max(0, Math.round((currentClosing - netSinceStart) * 1000) / 1000)
          : Math.max(0, Math.round((currentClosing + soldToday - adjustedToday) * 1000) / 1000);
      const unit = p.unitLabel || 'pcs';
      const cost = Number(p.costPrice || 0);
      const price = Number(p.price || 0);

      if (unit.toLowerCase() === 'kg') {
        totalOpeningKg += opening;
        totalClosingKg += currentClosing;
      }
      totalClosingCostValue += currentClosing * cost;
      totalClosingRetailValue += currentClosing * price;

      return {
        id: p.id,
        name: p.name,
        category: p.categoryName || 'General',
        unitLabel: unit,
        openingStock: opening,
        soldToday: Math.round(soldToday * 1000) / 1000,
        adjustedToday: Math.round(adjustedToday * 1000) / 1000,
        closingStock: currentClosing,
        unitPrice: price,
        costValue: currentClosing * cost,
      };
    });

    const lowStockItems = stockRows.filter((r) => r.closingStock <= 10);
    const deliveriesByCompany = Array.from(companyMap.values()).sort((a, b) => b.totalBilled - a.totalBilled);
    const totalCollected = cashIn + bankIn + cardIn;
    const grossProfitToday = totalSuppliedValue - totalCogsToday;
    const netProfitToday = grossProfitToday - totalExpenses;

    // Generate WhatsApp-ready executive reports
    const bodLines = [
      `*BEGINNING OF DAY (BOD) REPORT — ${shop.name}*`,
      `Date: ${key}`,
      ``,
      `*1. OPENING STOCK*`,
      ...(totalOpeningKg > 0 ? [`Total Meat/Bulk Stock: ${fmtQty(totalOpeningKg)} kg`] : []),
      ...stockRows.slice(0, 15).map((r) => `• ${r.name}: ${fmtQty(r.openingStock)} ${r.unitLabel}`),
      ...(lowStockItems.length > 0
        ? [``, `*Low Stock Alerts (${lowStockItems.length}):*`, ...lowStockItems.slice(0, 8).map((r) => `⚠ ${r.name}: ${fmtQty(r.closingStock)} ${r.unitLabel}`)]
        : []),
      ``,
      `*2. COMPANIES OWING (${companiesOwing.length}) — Total: ${fmt(totalReceivables)}*`,
      ...(companiesOwing.length === 0
        ? ['• No outstanding company debts']
        : companiesOwing.slice(0, 12).map((c) => `• ${c.name}: ${fmt(c.totalOwed)} (${c.unpaidOrdersCount} inv, ${c.oldestUnpaidDays}d old)`)),
      ``,
      `*3. YESTERDAY (${yKey}) SUMMARY*`,
      `• Billed Sales: ${fmt(Number(yesterdaySales._sum.totalAmount || 0))} (${yesterdaySales._count.id} orders)`,
      ...(yesterdayClose ? [`• Till Close Variance: ${fmt(Number(yesterdayClose.cashVariance || 0))}`] : []),
    ];

    const eodLines = [
      `*END OF DAY (EOD) REPORT — ${shop.name}*`,
      `Date: ${key}`,
      ``,
      `*1. SUPPLY & SALES SUMMARY*`,
      `• Orders Supplied: ${todaySales.length}`,
      ...(totalKgSupplied > 0 ? [`• Total Weight Supplied: ${fmtQty(totalKgSupplied)} kg`] : []),
      `• Total Billed Value: ${fmt(totalSuppliedValue)}`,
      `• New Credit Today: ${fmt(newCreditIssuedToday)}`,
      ``,
      `*2. MONEY COLLECTED TODAY*`,
      `• Cash: ${fmt(cashIn)}`,
      `• Bank Transfer: ${fmt(bankIn)}`,
      `• POS / Card: ${fmt(cardIn)}`,
      `• *Total Collected: ${fmt(totalCollected)}*${debtCollectionsFromPriorDays > 0 ? ` (incl. ${fmt(debtCollectionsFromPriorDays)} debt repayment)` : ''}`,
      `• Expenses Paid: ${fmt(totalExpenses)} (Cash: ${fmt(cashExpenses)}, Bank: ${fmt(bankExpenses)})`,
      `• Est. Net Profit: ${fmt(netProfitToday)}`,
      ``,
      `*3. DELIVERIES BY COMPANY*`,
      ...(deliveriesByCompany.length === 0
        ? ['• No deliveries recorded today']
        : deliveriesByCompany.slice(0, 15).map((d) => `• ${d.name}: ${fmt(d.totalBilled)} (Paid ${fmt(d.amountPaid)}${d.balanceOwed > 0 ? `, Owing ${fmt(d.balanceOwed)}` : ''}) — ${d.items.slice(0, 3).join(', ')}`)),
      ...(todayAdjustments.length > 0
        ? [
            ``,
            `*4. SPOILAGE / STOCK ADJUSTMENTS*`,
            ...todayAdjustments.map((a) => `• ${a.product.name}: ${Number(a.quantityDelta) > 0 ? '+' : ''}${fmtQty(Number(a.quantityDelta))} ${a.product.unitLabel} (${a.reason})`),
          ]
        : []),
      ``,
      `*CLOSING STOCK & TOTAL RECEIVABLES*`,
      ...(totalClosingKg > 0 ? [`• Closing Bulk Weight: ${fmtQty(totalClosingKg)} kg`] : []),
      `• Total Company Debts Outstanding: ${fmt(totalReceivables)} (${companiesOwing.length} companies)`,
    ];

    return NextResponse.json({
      shop,
      date: key,
      bod: {
        totalOpeningKg: Math.round(totalOpeningKg * 1000) / 1000,
        totalClosingCostValue,
        totalClosingRetailValue,
        stockRows,
        lowStockItems,
        companiesOwing,
        totalReceivables,
        yesterday: {
          date: yKey,
          salesTotal: Number(yesterdaySales._sum.totalAmount || 0),
          ordersCount: yesterdaySales._count.id,
          tillVariance: yesterdayClose?.cashVariance != null ? Number(yesterdayClose.cashVariance) : null,
          closed: yesterdayClose?.status === 'closed',
        },
      },
      eod: {
        ordersCount: todaySales.length,
        totalSuppliedValue,
        totalKgSupplied: Math.round(totalKgSupplied * 1000) / 1000,
        totalUnitsSupplied: Math.round(totalUnitsSupplied * 1000) / 1000,
        deliveriesByCompany,
        collections: {
          cashIn,
          bankIn,
          cardIn,
          totalCollected,
          debtCollectionsFromPriorDays,
        },
        newCreditIssuedToday,
        expenses: {
          total: totalExpenses,
          cashExpenses,
          bankExpenses,
          items: todayExpenses.map((e) => ({
            id: e.id,
            category: e.category,
            amount: Number(e.amount),
            paymentMethod: e.paymentMethod,
            note: e.note,
          })),
        },
        spoilageAndAdjustments: todayAdjustments.map((a) => ({
          id: a.id,
          productName: a.product.name,
          unitLabel: a.product.unitLabel,
          quantityDelta: Number(a.quantityDelta),
          reason: a.reason,
          status: a.status,
          notes: a.notes,
        })),
        grossProfitToday,
        netProfitToday,
        tillClose: todayClose
          ? {
              expectedCash: Number(todayClose.expectedCash),
              countedCash: todayClose.countedCash != null ? Number(todayClose.countedCash) : null,
              cashVariance: todayClose.cashVariance != null ? Number(todayClose.cashVariance) : null,
              status: todayClose.status,
            }
          : null,
      },
      whatsappBodText: bodLines.join('\n'),
      whatsappEodText: eodLines.join('\n'),
    });
  } catch (error) {
    console.error('Daily brief error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to build daily report' },
      { status: 500 }
    );
  }
}
