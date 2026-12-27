import { GoogleGenerativeAI } from '@google/generative-ai';
import { prisma } from '@server/prisma';
import { GEMINI_MODEL } from './gemini';

type PaymentMethod = 'cash' | 'bank_transfer' | 'card';
type Severity = 'success' | 'info' | 'warning' | 'danger';

export type ReconciliationFlag = { severity: Severity; title: string; detail: string };
export type InventoryCheck = { productId: string; name: string; systemStock: number; todaySold: number; actualStock?: number; variance?: number };
export type CashbookEntry = {
  id: string;
  time: string;
  type: 'sale' | 'debt_collection' | 'expense';
  direction: 'in' | 'out';
  paymentMethod: PaymentMethod;
  amount: number;
  label: string;
  counterparty: string;
  reference?: string | null;
  orderId?: string;
  hasProof?: boolean;
};

export type DailyReconciliation = {
  date: string;
  savedClose?: {
    id: string;
    openingFloat: number;
    countedCash: number | null;
    cashVariance: number | null;
    notes: string | null;
    status: string;
    closedAt: string | null;
    closedByName: string | null;
  } | null;
  metrics: {
    openingFloat: number;
    salesTotal: number;
    salesCount: number;
    debtCollectionsTotal: number;
    cashReceived: number;
    bankReceived: number;
    cardReceived: number;
    expenseTotal: number;
    cashExpenses: number;
    bankExpenses: number;
    cardExpenses: number;
    expectedCash: number;
    countedCash?: number;
    cashVariance?: number;
    outstandingBalance: number;
    bankProofsMissing: number;
  };
  ledger: CashbookEntry[];
  inventoryChecks: InventoryCheck[];
  flags: ReconciliationFlag[];
  aiSummary: string;
  actionItems: string[];
  limitations: string[];
};

const money = (value: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(value);
const numeric = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

function dateBounds(date?: string) {
  const selected = date ? new Date(`${date}T00:00:00.000`) : new Date();
  if (Number.isNaN(selected.valueOf())) throw new Error('Use a valid reconciliation date (YYYY-MM-DD).');
  const start = new Date(selected.getFullYear(), selected.getMonth(), selected.getDate());
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const yyyy = start.getFullYear();
  const mm = String(start.getMonth() + 1).padStart(2, '0');
  const dd = String(start.getDate()).padStart(2, '0');
  return { start, end, key: `${yyyy}-${mm}-${dd}` };
}

function methodOf(value: string | null | undefined): PaymentMethod {
  return value === 'bank_transfer' || value === 'card' ? value : 'cash';
}

function fallbackSummary(metrics: DailyReconciliation['metrics'], flags: ReconciliationFlag[]) {
  const cashPart = metrics.countedCash === undefined
    ? `Expected cash in till is ${money(metrics.expectedCash)} (opening float ${money(metrics.openingFloat)} + ${money(metrics.cashReceived)} cash in - ${money(metrics.cashExpenses)} cash expenses). Enter physical cash count to close the till.`
    : Math.abs(metrics.cashVariance || 0) < 1
      ? `Physical cash matches the expected till balance of ${money(metrics.expectedCash)}.`
      : `Counted cash differs from expected by ${money(Math.abs(metrics.cashVariance || 0))} (${(metrics.cashVariance || 0) < 0 ? 'short' : 'over'}).`;
  const priority = flags.find((flag) => flag.severity === 'danger' || flag.severity === 'warning');
  return `${cashPart} ${priority ? `${priority.title}: ${priority.detail}` : 'All checked figures balance cleanly.'}`;
}

async function aiNarrative(date: string, metrics: DailyReconciliation['metrics'], flags: ReconciliationFlag[]) {
  const fallback = {
    summary: fallbackSummary(metrics, flags),
    actionItems: flags.slice(0, 3).map((flag) => flag.detail),
  };
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return fallback;
  const prompt = `You are SupaShop's daily reconciliation assistant. Summarize only the verified figures below. Do not claim a sale is unrecorded unless the supplied physical stock variance supports it. Give 2 concise sentences and 2-4 practical action items. Return only JSON: {"summary":"...","actionItems":["..."]}.

Date: ${date}
Metrics: ${JSON.stringify(metrics)}
Flags: ${JSON.stringify(flags)}
`;
  try {
    const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({ model: GEMINI_MODEL });
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('AI reconciliation summary timed out')), 4000)
    );
    const result = await Promise.race([model.generateContent(prompt), timeout]);
    const response = result.response.text().replace(/```json|```/gi, '').trim();
    const match = response.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('No JSON response');
    const parsed = JSON.parse(match[0]) as { summary?: unknown; actionItems?: unknown };
    const summary = typeof parsed.summary === 'string' && parsed.summary.trim() ? parsed.summary.trim() : fallback.summary;
    const actionItems = Array.isArray(parsed.actionItems)
      ? parsed.actionItems.filter((value): value is string => typeof value === 'string' && value.trim().length > 0).slice(0, 4)
      : fallback.actionItems;
    return { summary, actionItems };
  } catch (error) {
    console.error('Daily reconciliation AI summary failed:', error);
    return fallback;
  }
}

/**
 * Produces an accounting-grade daily cashbook and reconciliation.
 * Captures:
 *  - Opening cash float
 *  - All payments received on the selected day (including debt repayments on older sales)
 *  - Cash vs Bank vs Card expenses
 *  - Chronological cashbook ledger replacing paper books
 *  - Optional physical cash & stock count checks
 */
export async function buildDailyReconciliation(
  shopId: string,
  options: {
    date?: string;
    openingFloat?: number;
    countedCash?: number;
    stockCounts?: Array<{ productId: string; actualStock: number }>;
    includeAi?: boolean;
  }
): Promise<DailyReconciliation> {
  const { start, end, key } = dateBounds(options.date);
  const explicitStockIds = (options.stockCounts || []).map((c) => c.productId);

  const [todaySales, todayInstallments, expenses, lowStockProducts, savedRecord] = await Promise.all([
    prisma.sale.findMany({
      where: { shopId, createdAt: { gte: start, lt: end } },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        orderId: true,
        totalAmount: true,
        amountPaid: true,
        outstandingBalance: true,
        paymentType: true,
        paymentMethod: true,
        proofOfPayment: true,
        bankReference: true,
        createdAt: true,
        customer: { select: { name: true } },
        installments: { select: { id: true } },
        saleItems: {
          select: {
            quantity: true,
            discountPercent: true,
            productId: true,
            product: { select: { id: true, name: true, stock: true } },
          },
        },
      },
    }),
    prisma.installment.findMany({
      where: {
        sale: { shopId },
        createdAt: { gte: start, lt: end },
      },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        amount: true,
        paymentMethod: true,
        proofOfPayment: true,
        bankReference: true,
        notes: true,
        createdAt: true,
        sale: {
          select: {
            id: true,
            orderId: true,
            createdAt: true,
            proofOfPayment: true,
            customer: { select: { name: true } },
          },
        },
      },
    }),
    prisma.expense.findMany({
      where: { shopId, expenseDate: { gte: start, lt: end } },
      orderBy: { expenseDate: 'asc' },
      select: {
        id: true,
        category: true,
        amount: true,
        paymentMethod: true,
        reference: true,
        note: true,
        expenseDate: true,
        paidByUser: { select: { name: true } },
      },
    }),
    prisma.product.findMany({
      where: {
        shopId,
        OR: [
          { stock: { lte: 10 } },
          ...(explicitStockIds.length > 0 ? [{ id: { in: explicitStockIds } }] : []),
        ],
      },
      select: { id: true, name: true, stock: true },
      orderBy: { stock: 'asc' },
      take: 25,
    }),
    prisma.dailyReconciliationRecord.findUnique({
      where: { shopId_reconciliationDate: { shopId, reconciliationDate: key } },
      include: { closedBy: { select: { name: true } } },
    }).catch(() => null),
  ]);

  const products = [
    ...lowStockProducts,
    ...todaySales.flatMap((s) => s.saleItems.map((si) => si.product)),
  ];

  const receipts: Record<PaymentMethod, number> = { cash: 0, bank_transfer: 0, card: 0 };
  const dailySold = new Map<string, number>();
  const flags: ReconciliationFlag[] = [];
  const ledger: CashbookEntry[] = [];

  let outstandingBalance = 0;
  let bankProofsMissing = 0;
  let highDiscountLines = 0;
  let debtCollectionsTotal = 0;

  // 1. Process all installment payments received TODAY (both today's sales AND prior-day debt repayments)
  for (const inst of todayInstallments) {
    const method = methodOf(inst.paymentMethod);
    const amt = numeric(inst.amount);
    receipts[method] += amt;

    const isPriorSale = inst.sale.createdAt < start;
    if (isPriorSale) debtCollectionsTotal += amt;

    const hasProof = Boolean(inst.proofOfPayment || inst.sale.proofOfPayment);
    if (method === 'bank_transfer' && !hasProof) bankProofsMissing += 1;

    ledger.push({
      id: `inst-${inst.id}`,
      time: inst.createdAt.toISOString(),
      type: isPriorSale ? 'debt_collection' : 'sale',
      direction: 'in',
      paymentMethod: method,
      amount: amt,
      label: isPriorSale ? `Debt Payment (#${inst.sale.orderId})` : `Sale #${inst.sale.orderId}`,
      counterparty: inst.sale.customer?.name || 'Walk-in customer',
      reference: inst.bankReference || inst.notes || null,
      orderId: inst.sale.orderId,
      hasProof,
    });
  }

  // 2. Process today's sales for totals, discounts, stock sold, and legacy full sales without installment rows
  for (const sale of todaySales) {
    outstandingBalance += numeric(sale.outstandingBalance);

    if (sale.installments.length === 0) {
      const paid = numeric(sale.amountPaid);
      if (paid > 0) {
        const method = methodOf(sale.paymentMethod);
        receipts[method] += paid;
        const hasProof = Boolean(sale.proofOfPayment);
        if (method === 'bank_transfer' && !hasProof) bankProofsMissing += 1;
        ledger.push({
          id: `sale-${sale.id}`,
          time: sale.createdAt.toISOString(),
          type: 'sale',
          direction: 'in',
          paymentMethod: method,
          amount: paid,
          label: `Sale #${sale.orderId}`,
          counterparty: sale.customer?.name || 'Walk-in customer',
          reference: sale.bankReference || null,
          orderId: sale.orderId,
          hasProof,
        });
      }
    }

    for (const item of sale.saleItems) {
      dailySold.set(item.productId, (dailySold.get(item.productId) || 0) + Number(item.quantity));
      if (numeric(item.discountPercent) >= 20) highDiscountLines += 1;
    }
  }

  // 3. Process today's expenses separated by payment method
  let cashExpenses = 0;
  let bankExpenses = 0;
  let cardExpenses = 0;
  for (const exp of expenses) {
    const amt = numeric(exp.amount);
    const method = methodOf(exp.paymentMethod);
    if (method === 'bank_transfer') bankExpenses += amt;
    else if (method === 'card') cardExpenses += amt;
    else cashExpenses += amt;

    ledger.push({
      id: `exp-${exp.id}`,
      time: exp.expenseDate.toISOString(),
      type: 'expense',
      direction: 'out',
      paymentMethod: method,
      amount: amt,
      label: `Expense: ${exp.category}`,
      counterparty: exp.paidByUser?.name || 'Shop Staff',
      reference: exp.reference || exp.note || null,
    });
  }

  ledger.sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());

  const salesTotal = todaySales.reduce((sum, sale) => sum + numeric(sale.totalAmount), 0);
  const expenseTotal = cashExpenses + bankExpenses + cardExpenses;
  const openingFloat = options.openingFloat !== undefined
    ? Math.max(0, numeric(options.openingFloat))
    : savedRecord
      ? numeric(savedRecord.openingFloat)
      : 0;

  const expectedCash = openingFloat + receipts.cash - cashExpenses;
  const countedCash = options.countedCash !== undefined
    ? Math.max(0, numeric(options.countedCash))
    : savedRecord?.countedCash != null
      ? numeric(savedRecord.countedCash)
      : undefined;
  const cashVariance = countedCash === undefined ? undefined : countedCash - expectedCash;

  if (countedCash === undefined) {
    flags.push({
      severity: 'info',
      title: 'Cash count needed',
      detail: `Expected till balance is ${money(expectedCash)} (opening float ${money(openingFloat)} + ${money(receipts.cash)} cash in − ${money(cashExpenses)} cash expenses). Enter your physical cash count to close the day.`,
    });
  } else {
    const variance = cashVariance ?? 0;
    if (variance < -0.5) {
      flags.push({
        severity: 'danger',
        title: 'Cash till is short',
        detail: `Counted cash is ${money(Math.abs(variance))} below expected. Check cash sales, change given, and unrecorded petty cash expenses.`,
      });
    } else if (variance > 0.5) {
      flags.push({
        severity: 'warning',
        title: 'Cash till is over',
        detail: `Counted cash is ${money(variance)} above expected. Check for an unrecorded cash sale or duplicate expense entry.`,
      });
    } else {
      flags.push({
        severity: 'success',
        title: 'Cash till reconciles',
        detail: `Physical cash matches expected till balance (${money(expectedCash)}).`,
      });
    }
  }

  if (bankProofsMissing) {
    flags.push({
      severity: 'warning',
      title: 'Bank transfers missing receipt proof',
      detail: `${bankProofsMissing} transfer payment${bankProofsMissing === 1 ? '' : 's'} have no uploaded receipt — match them against your bank statement.`,
    });
  }
  if (outstandingBalance > 0) {
    flags.push({
      severity: 'warning',
      title: 'New credit balances today',
      detail: `${money(outstandingBalance)} remains unpaid from today's sales.`,
    });
  }
  if (debtCollectionsTotal > 0) {
    flags.push({
      severity: 'success',
      title: 'Debt collections included',
      detail: `${money(debtCollectionsTotal)} was collected today toward previous credit sales and included in today's cashbook.`,
    });
  }
  if (highDiscountLines) {
    flags.push({
      severity: 'info',
      title: 'High discounts recorded',
      detail: `${highDiscountLines} line item${highDiscountLines === 1 ? '' : 's'} had a discount of 20% or more.`,
    });
  }

  const productById = new Map(products.map((product) => [product.id, product]));
  const suggestedIds = [
    ...[...dailySold.entries()].sort((left, right) => right[1] - left[1]).map(([id]) => id),
    ...products.filter((product) => Number(product.stock) <= 10).map((product) => product.id),
  ];
  const seen = new Set<string>();
  const suppliedCounts = new Map(
    (options.stockCounts || []).map((count) => [count.productId, Math.max(0, Math.round(numeric(count.actualStock) * 1000) / 1000)])
  );
  const inventoryChecks: InventoryCheck[] = [];
  for (const id of suggestedIds) {
    if (seen.has(id) || inventoryChecks.length >= 12) continue;
    seen.add(id);
    const product = productById.get(id);
    if (!product) continue;
    const systemStock = Number(product.stock);
    const actualStock = suppliedCounts.get(id);
    const variance = actualStock === undefined ? undefined : Math.round((actualStock - systemStock) * 1000) / 1000;
    inventoryChecks.push({
      productId: product.id,
      name: product.name,
      systemStock,
      todaySold: Math.round((dailySold.get(product.id) || 0) * 1000) / 1000,
      actualStock,
      variance,
    });
    if (variance !== undefined && variance < 0) {
      flags.push({
        severity: 'danger',
        title: `Stock is short: ${product.name}`,
        detail: `Physical count is ${Math.abs(variance)} below system stock. Review unrecorded sales, trimming loss, or spoilage.`,
      });
    }
    if (variance !== undefined && variance > 0) {
      flags.push({
        severity: 'warning',
        title: `Stock is over: ${product.name}`,
        detail: `Physical count is ${variance} above system stock. Review receiving or scale accuracy.`,
      });
    }
  }

  const metrics: DailyReconciliation['metrics'] = {
    openingFloat,
    salesTotal,
    salesCount: todaySales.length,
    debtCollectionsTotal,
    cashReceived: receipts.cash,
    bankReceived: receipts.bank_transfer,
    cardReceived: receipts.card,
    expenseTotal,
    cashExpenses,
    bankExpenses,
    cardExpenses,
    expectedCash,
    countedCash,
    cashVariance,
    outstandingBalance,
    bankProofsMissing,
  };

  const narrative = options.includeAi
    ? await aiNarrative(key, metrics, flags)
    : {
        summary: fallbackSummary(metrics, flags),
        actionItems: flags.slice(0, 3).map((flag) => flag.detail),
      };
  return {
    date: key,
    savedClose: savedRecord
      ? {
          id: savedRecord.id,
          openingFloat: numeric(savedRecord.openingFloat),
          countedCash: savedRecord.countedCash != null ? numeric(savedRecord.countedCash) : null,
          cashVariance: savedRecord.cashVariance != null ? numeric(savedRecord.cashVariance) : null,
          notes: savedRecord.notes,
          status: savedRecord.status,
          closedAt: savedRecord.closedAt ? savedRecord.closedAt.toISOString() : null,
          closedByName: savedRecord.closedBy?.name || null,
        }
      : null,
    metrics,
    ledger,
    inventoryChecks,
    flags,
    aiSummary: narrative.summary,
    actionItems: narrative.actionItems,
    limitations: [
      'Only expenses paid with Cash are deducted from expected till cash; Bank Transfer and Card expenses appear under Bank Outflows.',
      'Physical stock variance is flagged only after you enter an actual shelf count.',
    ],
  };
}
