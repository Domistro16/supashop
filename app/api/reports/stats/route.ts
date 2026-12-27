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
            todayCount,
            yesterdayCount,
            debtorAgg,
            pendingProofSales,
            pendingOnlineOrders,
        ] = await Promise.all([
            getPeriodCashStats(startOfToday, endOfToday),
            getPeriodCashStats(startOfYesterday, startOfToday),
            getPeriodCashStats(startOfMonth, startOfNextMonth),
            prisma.sale.count({
                where: { shopId, createdAt: { gte: startOfToday, lt: endOfToday } },
            }),
            prisma.sale.count({
                where: { shopId, createdAt: { gte: startOfYesterday, lt: startOfToday } },
            }),
            prisma.sale.aggregate({
                where: { shopId, outstandingBalance: { gt: 0 } },
                _sum: { outstandingBalance: true },
                _count: { id: true },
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
        ]);

        const revenueChange = pctChange(todayStats.revenue, yesterdayStats.revenue);
        const profitChange = pctChange(todayStats.netProfit, yesterdayStats.netProfit);
        const salesChange = pctChange(todayCount, yesterdayCount);

        return NextResponse.json({
            revenue: todayStats.revenue,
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
            outstandingDebtors: Number(debtorAgg._sum.outstandingBalance || 0),
            debtorsCount: debtorAgg._count.id || 0,
            pendingProofsCount: pendingProofSales,
            pendingOnlineOrdersCount: pendingOnlineOrders,
        });
    } catch (error) {
        console.error('Get stats error:', error);
        return NextResponse.json({ error: 'Failed to fetch stats' }, { status: 500 });
    }
}
