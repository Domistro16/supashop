import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';

type PaymentChannel = 'cash' | 'bank_transfer' | 'card';

function normalizeChannel(method?: string | null): PaymentChannel {
    if (method === 'bank_transfer' || method === 'transfer') return 'bank_transfer';
    if (method === 'card' || method === 'pos') return 'card';
    return 'cash';
}

function pctChange(current: number, previous: number): number {
    if (previous === 0) {
        return current > 0 ? 100 : 0;
    }
    return ((current - previous) / Math.abs(previous)) * 100;
}

export async function GET(request: NextRequest) {
    try {
        const authResult = await verifyAuth(request);
        if (!authResult.user) {
            return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
        }

        const shopId = getShopId(request);
        if (!shopId) {
            return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
        }

        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const endOfToday = new Date(startOfToday);
        endOfToday.setDate(endOfToday.getDate() + 1);

        const startOfYesterday = new Date(startOfToday);
        startOfYesterday.setDate(startOfYesterday.getDate() - 1);

        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const startOfNextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);

        // Compute cash-basis inflows & gross profit for a date range,
        // combining installment rows AND legacy full sales without installment rows.
        const getPeriodCashStats = async (start: Date, end: Date) => {
            const [installments, legacySales, expenses] = await Promise.all([
                prisma.installment.findMany({
                    where: {
                        sale: { shopId },
                        createdAt: { gte: start, lt: end },
                    },
                    include: {
                        sale: {
                            include: { saleItems: true },
                        },
                    },
                }),
                prisma.sale.findMany({
                    where: {
                        shopId,
                        createdAt: { gte: start, lt: end },
                        installments: { none: {} },
                        amountPaid: { gt: 0 },
                    },
                    include: { saleItems: true },
                }),
                prisma.expense.findMany({
                    where: {
                        shopId,
                        expenseDate: { gte: start, lt: end },
                    },
                    select: { amount: true, paymentMethod: true },
                }),
            ]);

            let revenue = 0;
            let grossProfit = 0;
            const byChannel: Record<PaymentChannel, number> = {
                cash: 0,
                bank_transfer: 0,
                card: 0,
            };

            const calcSaleMargin = (sale: { totalAmount: any; saleItems?: Array<{ quantity: any; costPrice: any }> }) => {
                const saleTotal = Number(sale.totalAmount);
                if (saleTotal <= 0) return 0;
                const totalCost = (sale.saleItems || []).reduce((acc, item) => {
                    const cost = Number(item.costPrice) > 0 ? Number(item.costPrice) : 0;
                    return acc + Number(item.quantity) * cost;
                }, 0);
                return (saleTotal - totalCost) / saleTotal;
            };

            for (const inst of installments) {
                const amount = Number(inst.amount);
                revenue += amount;
                byChannel[normalizeChannel(inst.paymentMethod)] += amount;
                grossProfit += amount * calcSaleMargin(inst.sale);
            }

            for (const sale of legacySales) {
                const amount = Number(sale.amountPaid);
                revenue += amount;
                byChannel[normalizeChannel(sale.paymentMethod)] += amount;
                grossProfit += amount * calcSaleMargin(sale);
            }

            let expensesTotal = 0;
            let cashExpenses = 0;
            let bankExpenses = 0;
            for (const exp of expenses) {
                const amt = Number(exp.amount);
                expensesTotal += amt;
                if (normalizeChannel(exp.paymentMethod) === 'cash') {
                    cashExpenses += amt;
                } else {
                    bankExpenses += amt;
                }
            }

            return {
                revenue,
                grossProfit,
                expensesTotal,
                cashExpenses,
                bankExpenses,
                netProfit: grossProfit - expensesTotal,
                byChannel,
            };
        };

        const [
            todayStats,
            yesterdayStats,
            monthStats,
            todaySalesSummary,
            yesterdayCount,
            unpaidSales,
            pendingProofSales,
            pendingOnlineOrders,
            purchaseOrders,
            productsSnapshot,
        ] = await Promise.all([
            getPeriodCashStats(startOfToday, endOfToday),
            getPeriodCashStats(startOfYesterday, startOfToday),
            getPeriodCashStats(startOfMonth, startOfNextMonth),
            prisma.sale.aggregate({
                where: { shopId, createdAt: { gte: startOfToday, lt: endOfToday } },
                _count: { id: true },
                _sum: { totalAmount: true, outstandingBalance: true },
            }),
            prisma.sale.count({
                where: { shopId, createdAt: { gte: startOfYesterday, lt: startOfToday } },
            }),
            prisma.sale.findMany({
                where: { shopId, outstandingBalance: { gt: 0 } },
                select: {
                    id: true,
                    orderId: true,
                    totalAmount: true,
                    amountPaid: true,
                    outstandingBalance: true,
                    creditDueDate: true,
                    createdAt: true,
                    customer: {
                        select: { id: true, name: true, phone: true, creditDueDays: true },
                    },
                },
                orderBy: [{ creditDueDate: 'asc' }, { createdAt: 'asc' }],
                take: 120,
            }),
            prisma.sale.count({
                where: {
                    shopId,
                    paymentStatus: 'pending',
                    OR: [
                        { proofOfPayment: { not: null } },
                        { installments: { some: { proofOfPayment: { not: null } } } },
                    ],
                },
            }),
            prisma.sale.count({
                where: {
                    shopId,
                    isOnlineOrder: true,
                    orderStatus: { in: ['pending', 'awaiting_payment', 'paid_unverified'] },
                },
            }),
            prisma.purchaseOrder.findMany({
                where: { shopId, status: { not: 'cancelled' } },
                select: {
                    id: true,
                    poNumber: true,
                    status: true,
                    totalAmount: true,
                    transportCost: true,
                    amountPaid: true,
                    dueDate: true,
                    createdAt: true,
                    receivedAt: true,
                    supplier: { select: { id: true, name: true, phone: true } },
                    items: {
                        select: {
                            quantityOrdered: true,
                            product: { select: { name: true, unitLabel: true } },
                        },
                    },
                },
                orderBy: { createdAt: 'desc' },
                take: 200,
            }),
            prisma.product.findMany({
                where: { shopId },
                select: { stock: true, unitLabel: true, costPrice: true, price: true },
            }),
        ]);

        const startTodayMs = startOfToday.getTime();
        const calcDueMeta = (due: Date | null) => {
            if (!due) return { status: 'no_date' as const, daysDelta: null as number | null };
            const dueStartMs = new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime();
            const daysDelta = Math.round((dueStartMs - startTodayMs) / 86_400_000);
            const status =
                daysDelta < 0
                    ? ('overdue' as const)
                    : daysDelta === 0
                        ? ('due_today' as const)
                        : daysDelta <= 7
                            ? ('due_soon' as const)
                            : ('upcoming' as const);
            return { status, daysDelta };
        };

        // Customer payment due alerts (money owed to us)
        let outstandingDebtors = 0;
        let overdueCustomersCount = 0;
        let dueTodayCustomersCount = 0;
        let dueSoonCustomersCount = 0;

        const customerAlerts = unpaidSales
            .map((sale) => {
                const balance = Number(sale.outstandingBalance || 0);
                outstandingDebtors += balance;
                const fallbackDays = sale.customer?.creditDueDays || 7;
                const effectiveDue =
                    sale.creditDueDate || new Date(sale.createdAt.getTime() + fallbackDays * 86_400_000);
                const meta = calcDueMeta(effectiveDue);
                if (meta.status === 'overdue') overdueCustomersCount += 1;
                else if (meta.status === 'due_today') dueTodayCustomersCount += 1;
                else if (meta.status === 'due_soon') dueSoonCustomersCount += 1;

                return {
                    saleId: sale.id,
                    orderId: sale.orderId,
                    customerId: sale.customer?.id || null,
                    customerName: sale.customer?.name || 'Walk-in customer',
                    customerPhone: sale.customer?.phone || null,
                    totalAmount: Number(sale.totalAmount),
                    amountPaid: Number(sale.amountPaid),
                    outstandingBalance: balance,
                    dueDate: effectiveDue.toISOString(),
                    status: meta.status,
                    daysDelta: meta.daysDelta,
                };
            })
            .sort((a, b) => (a.daysDelta ?? 9999) - (b.daysDelta ?? 9999));

        // Purchase totals & supplier payment due alerts (money we owe suppliers)
        let todayPurchasesTotal = 0;
        let todayPurchasesCount = 0;
        let todayPurchasesKg = 0;
        let monthPurchasesTotal = 0;
        let unpaidPurchasesTotal = 0;
        let unpaidPurchasesCount = 0;
        let overduePurchasesCount = 0;
        let dueTodayPurchasesCount = 0;
        let dueSoonPurchasesCount = 0;

        const purchaseAlerts: Array<{
            poId: string;
            poNumber: string;
            supplierId: string;
            supplierName: string;
            supplierPhone: string | null;
            totalAmount: number;
            amountPaid: number;
            balanceOwed: number;
            dueDate: string | null;
            status: 'overdue' | 'due_today' | 'due_soon' | 'upcoming' | 'no_date';
            daysDelta: number | null;
            itemsSummary: string;
        }> = [];

        const recentPurchases = purchaseOrders.slice(0, 6).map((po) => {
            const grandTotal = Number(po.totalAmount) + Number(po.transportCost || 0);
            const paid = Number(po.amountPaid || 0);
            const balance = Math.max(0, grandTotal - paid);
            const itemsSummary = po.items
                .slice(0, 2)
                .map((i) => `${i.product?.name || 'Item'} (${Number(i.quantityOrdered)} ${i.product?.unitLabel || 'kg'})`)
                .join(', ');
            return {
                id: po.id,
                poNumber: po.poNumber,
                supplierName: po.supplier?.name || 'Supplier',
                totalAmount: grandTotal,
                amountPaid: paid,
                balanceOwed: balance,
                dueDate: po.dueDate ? po.dueDate.toISOString() : null,
                createdAt: po.createdAt.toISOString(),
                itemsSummary,
            };
        });

        for (const po of purchaseOrders) {
            const grandTotal = Number(po.totalAmount) + Number(po.transportCost || 0);
            const paid = Number(po.amountPaid || 0);
            const balance = Math.max(0, grandTotal - paid);
            const effectiveDate = po.receivedAt || po.createdAt;

            if (effectiveDate >= startOfToday && effectiveDate < endOfToday) {
                todayPurchasesTotal += grandTotal;
                todayPurchasesCount += 1;
                for (const it of po.items) {
                    if ((it.product?.unitLabel || 'kg').toLowerCase() === 'kg') {
                        todayPurchasesKg += Number(it.quantityOrdered);
                    }
                }
            }
            if (effectiveDate >= startOfMonth && effectiveDate < startOfNextMonth) {
                monthPurchasesTotal += grandTotal;
            }

            if (balance > 0.01) {
                unpaidPurchasesTotal += balance;
                unpaidPurchasesCount += 1;
                const meta = calcDueMeta(po.dueDate);
                if (meta.status === 'overdue') overduePurchasesCount += 1;
                else if (meta.status === 'due_today') dueTodayPurchasesCount += 1;
                else if (meta.status === 'due_soon') dueSoonPurchasesCount += 1;

                const itemsSummary = po.items
                    .slice(0, 2)
                    .map((i) => `${i.product?.name || 'Item'} (${Number(i.quantityOrdered)} ${i.product?.unitLabel || 'kg'})`)
                    .join(', ');

                purchaseAlerts.push({
                    poId: po.id,
                    poNumber: po.poNumber,
                    supplierId: po.supplier?.id || '',
                    supplierName: po.supplier?.name || 'Supplier',
                    supplierPhone: po.supplier?.phone || null,
                    totalAmount: grandTotal,
                    amountPaid: paid,
                    balanceOwed: balance,
                    dueDate: po.dueDate ? po.dueDate.toISOString() : null,
                    status: meta.status,
                    daysDelta: meta.daysDelta,
                    itemsSummary,
                });
            }
        }

        purchaseAlerts.sort((a, b) => (a.daysDelta ?? 9999) - (b.daysDelta ?? 9999));

        // Stock on hand snapshot
        let totalStockKg = 0;
        let lowStockCount = 0;
        let inventoryCostValue = 0;
        for (const p of productsSnapshot) {
            const qty = Number(p.stock || 0);
            if ((p.unitLabel || '').toLowerCase() === 'kg') {
                totalStockKg += qty;
            }
            if (qty <= 10) lowStockCount += 1;
            const unitVal = Number(p.costPrice || 0) > 0 ? Number(p.costPrice) : Number(p.price || 0);
            inventoryCostValue += qty * unitVal;
        }

        const todayCount = todaySalesSummary._count.id || 0;
        const todayBilled = Number(todaySalesSummary._sum.totalAmount || 0);
        const todayCreditIssued = Number(todaySalesSummary._sum.outstandingBalance || 0);

        const revenueChange = pctChange(todayStats.revenue, yesterdayStats.revenue);
        const profitChange = pctChange(todayStats.netProfit, yesterdayStats.netProfit);
        const salesChange = pctChange(todayCount, yesterdayCount);

        return NextResponse.json({
            revenue: todayStats.revenue,
            todayBilled,
            todayCreditIssued,
            profit: todayStats.netProfit,
            grossProfit: todayStats.grossProfit,
            expenses: todayStats.expensesTotal,
            cashExpenses: todayStats.cashExpenses,
            bankExpenses: todayStats.bankExpenses,
            salesCount: todayCount,
            revenueChange,
            profitChange,
            salesChange,
            channels: todayStats.byChannel,
            expectedTillCash: todayStats.byChannel.cash - todayStats.cashExpenses,
            monthRevenue: monthStats.revenue,
            monthExpenses: monthStats.expensesTotal,
            monthNetProfit: monthStats.netProfit,
            outstandingDebtors: Math.round(outstandingDebtors * 100) / 100,
            debtorsCount: unpaidSales.length,
            pendingProofsCount: pendingProofSales,
            pendingOnlineOrdersCount: pendingOnlineOrders,
            // Purchases & Stock Payables
            todayPurchasesTotal: Math.round(todayPurchasesTotal * 100) / 100,
            todayPurchasesCount,
            todayPurchasesKg: Math.round(todayPurchasesKg * 1000) / 1000,
            monthPurchasesTotal: Math.round(monthPurchasesTotal * 100) / 100,
            unpaidPurchasesTotal: Math.round(unpaidPurchasesTotal * 100) / 100,
            unpaidPurchasesCount,
            recentPurchases,
            // Stock on hand
            totalStockKg: Math.round(totalStockKg * 1000) / 1000,
            lowStockCount,
            inventoryCostValue: Math.round(inventoryCostValue * 100) / 100,
            // Payment Due Alerts
            dueAlerts: {
                customerAlerts: customerAlerts.slice(0, 15),
                purchaseAlerts: purchaseAlerts.slice(0, 15),
                summary: {
                    overdueCustomersCount,
                    dueTodayCustomersCount,
                    dueSoonCustomersCount,
                    overduePurchasesCount,
                    dueTodayPurchasesCount,
                    dueSoonPurchasesCount,
                },
            },
        });
    } catch (error) {
        console.error('Get stats error:', error);
        return NextResponse.json({ error: 'Failed to fetch stats' }, { status: 500 });
    }
}
