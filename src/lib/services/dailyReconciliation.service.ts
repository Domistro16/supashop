import { GoogleGenerativeAI } from '@google/generative-ai';
import { prisma } from '@server/prisma';
import { GEMINI_MODEL } from './gemini';

type PaymentMethod = 'cash' | 'bank_transfer' | 'card';
type Severity = 'success' | 'info' | 'warning' | 'danger';

export type ReconciliationFlag = { severity: Severity; title: string; detail: string };
export type InventoryCheck = { productId: string; name: string; systemStock: number; todaySold: number; actualStock?: number; variance?: number };
export type DailyReconciliation = {
  date: string;
  metrics: {
    salesTotal: number;
    cashReceived: number;
    bankReceived: number;
    cardReceived: number;
    expenseTotal: number;
    expectedCash: number;
    countedCash?: number;
    cashVariance?: number;
    outstandingBalance: number;
    bankProofsMissing: number;
  };
  inventoryChecks: InventoryCheck[];
  flags: ReconciliationFlag[];
  aiSummary: string;
  actionItems: string[];
  limitations: string[];
};

const money = (value: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(value);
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
  return { start, end, key: start.toISOString().slice(0, 10) };
}

function methodOf(value: string | null | undefined): PaymentMethod {
  return value === 'bank_transfer' || value === 'card' ? value : 'cash';
}

function fallbackSummary(metrics: DailyReconciliation['metrics'], flags: ReconciliationFlag[]) {
  const cashPart = metrics.countedCash === undefined
    ? `Expected cash is ${money(metrics.expectedCash)}; enter the physical cash count to complete the cash check.`
    : metrics.cashVariance === 0
      ? `Cash count matches the expected ${money(metrics.expectedCash)}.`
      : `Cash count differs from expected by ${money(Math.abs(metrics.cashVariance || 0))}.`;
  const priority = flags.find((flag) => flag.severity === 'danger' || flag.severity === 'warning');
  return `${cashPart} ${priority ? `${priority.title}: ${priority.detail}` : 'No high-priority reconciliation issue was found.'}`;
}

async function aiNarrative(date: string, metrics: DailyReconciliation['metrics'], flags: ReconciliationFlag[]) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return { summary: fallbackSummary(metrics, flags), actionItems: flags.slice(0, 3).map((flag) => flag.detail) };
  const prompt = `You are SupaShop's daily reconciliation assistant. Summarize only the verified figures below. Do not claim a sale is unrecorded unless the supplied physical stock variance supports it. Give 2 concise sentences and 2-4 practical action items. Return only JSON: {"summary":"...","actionItems":["..."]}.

Date: ${date}
Metrics: ${JSON.stringify(metrics)}
Flags: ${JSON.stringify(flags)}
`;
  try {
    const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({ model: GEMINI_MODEL });
    const response = (await model.generateContent(prompt)).response.text().replace(/```json|```/gi, '').trim();
    const match = response.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('No JSON response');
    const parsed = JSON.parse(match[0]) as { summary?: unknown; actionItems?: unknown };
    const summary = typeof parsed.summary === 'string' && parsed.summary.trim() ? parsed.summary.trim() : fallbackSummary(metrics, flags);
    const actionItems = Array.isArray(parsed.actionItems)
      ? parsed.actionItems.filter((value): value is string => typeof value === 'string' && value.trim().length > 0).slice(0, 4)
      : flags.slice(0, 3).map((flag) => flag.detail);
    return { summary, actionItems };
  } catch (error) {
    console.error('Daily reconciliation AI summary failed:', error);
    return { summary: fallbackSummary(metrics, flags), actionItems: flags.slice(0, 3).map((flag) => flag.detail) };
  }
}

/**
 * Produces a data-grounded daily reconciliation. Actual cash and physical
 * stock are optional operator inputs; without them the report refuses to
 * invent a cash shortage or an unrecorded sale.
 */
export async function buildDailyReconciliation(shopId: string, options: { date?: string; countedCash?: number; stockCounts?: Array<{ productId: string; actualStock: number }> }): Promise<DailyReconciliation> {
  const { start, end, key } = dateBounds(options.date);
  const [sales, expenses, products] = await Promise.all([
    prisma.sale.findMany({
      where: { shopId, createdAt: { gte: start, lt: end } },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true, orderId: true, totalAmount: true, amountPaid: true, outstandingBalance: true, paymentType: true, paymentMethod: true, proofOfPayment: true,
        installments: { select: { amount: true, paymentMethod: true, proofOfPayment: true } },
        saleItems: { select: { quantity: true, discountPercent: true, productId: true, product: { select: { name: true } } } },
      },
    }),
    prisma.expense.findMany({ where: { shopId, expenseDate: { gte: start, lt: end } }, select: { amount: true } }),
    prisma.product.findMany({ where: { shopId }, select: { id: true, name: true, stock: true }, orderBy: { stock: 'asc' } }),
  ]);

  const receipts: Record<PaymentMethod, number> = { cash: 0, bank_transfer: 0, card: 0 };
  const dailySold = new Map<string, number>();
  const flags: ReconciliationFlag[] = [];
  let outstandingBalance = 0;
  let bankProofsMissing = 0;
  let highDiscountLines = 0;

  for (const sale of sales) {
    outstandingBalance += numeric(sale.outstandingBalance);
    if (sale.paymentType === 'installment' && sale.installments.length) {
      for (const installment of sale.installments) {
        const method = methodOf(installment.paymentMethod);
        receipts[method] += numeric(installment.amount);
        if (method === 'bank_transfer' && !installment.proofOfPayment) bankProofsMissing += 1;
      }
    } else {
      const method = methodOf(sale.paymentMethod);
      receipts[method] += numeric(sale.amountPaid) || numeric(sale.totalAmount);
      if (method === 'bank_transfer' && !sale.proofOfPayment && !sale.installments.some((installment) => installment.proofOfPayment)) bankProofsMissing += 1;
    }
    for (const item of sale.saleItems) {
      dailySold.set(item.productId, (dailySold.get(item.productId) || 0) + item.quantity);
      if (numeric(item.discountPercent) >= 20) highDiscountLines += 1;
    }
  }

  const salesTotal = sales.reduce((sum, sale) => sum + numeric(sale.totalAmount), 0);
  const expenseTotal = expenses.reduce((sum, expense) => sum + numeric(expense.amount), 0);
  const expectedCash = receipts.cash - expenseTotal;
  const countedCash = options.countedCash === undefined ? undefined : Math.max(0, numeric(options.countedCash));
  const cashVariance = countedCash === undefined ? undefined : countedCash - expectedCash;

  if (countedCash === undefined) {
    flags.push({ severity: 'info', title: 'Cash count needed', detail: `System expects ${money(expectedCash)} cash after ${money(expenseTotal)} of recorded expenses. Enter the physical cash count to complete this check.` });
  } else {
    const variance = cashVariance ?? 0;
    if (variance < -0.01) {
      flags.push({ severity: 'danger', title: 'Cash is short', detail: `Counted cash is ${money(Math.abs(variance))} below the expected amount. Review cash sales and recorded expenses.` });
    } else if (variance > 0.01) {
      flags.push({ severity: 'warning', title: 'Cash is over', detail: `Counted cash is ${money(variance)} above the expected amount. Look for an unrecorded cash sale or expense.` });
    } else {
      flags.push({ severity: 'success', title: 'Cash reconciles', detail: `Physical cash matches the expected ${money(expectedCash)}.` });
    }
  }
  if (bankProofsMissing) flags.push({ severity: 'warning', title: 'Bank payment proofs missing', detail: `${bankProofsMissing} bank-transfer payment${bankProofsMissing === 1 ? '' : 's'} need a proof image or operator review.` });
  if (outstandingBalance > 0) flags.push({ severity: 'warning', title: 'Outstanding customer balances', detail: `${money(outstandingBalance)} remains unpaid from today's sales.` });
  if (highDiscountLines) flags.push({ severity: 'info', title: 'High discounts recorded', detail: `${highDiscountLines} item line${highDiscountLines === 1 ? '' : 's'} had a discount of 20% or more.` });

  const productById = new Map(products.map((product) => [product.id, product]));
  const suggestedIds = [...products.filter((product) => product.stock <= 10).map((product) => product.id), ...[...dailySold.entries()].sort((left, right) => right[1] - left[1]).map(([id]) => id)];
  const seen = new Set<string>();
  const suppliedCounts = new Map((options.stockCounts || []).map((count) => [count.productId, Math.max(0, Math.floor(numeric(count.actualStock)))]));
  const inventoryChecks: InventoryCheck[] = [];
  for (const id of suggestedIds) {
    if (seen.has(id) || inventoryChecks.length >= 12) continue;
    seen.add(id);
    const product = productById.get(id);
    if (!product) continue;
    const actualStock = suppliedCounts.get(id);
    const variance = actualStock === undefined ? undefined : actualStock - product.stock;
    inventoryChecks.push({ productId: product.id, name: product.name, systemStock: product.stock, todaySold: dailySold.get(product.id) || 0, actualStock, variance });
    if (variance !== undefined && variance < 0) flags.push({ severity: 'danger', title: `Stock is short: ${product.name}`, detail: `Physical count is ${Math.abs(variance)} unit${Math.abs(variance) === 1 ? '' : 's'} below system stock. Review unrecorded sales, damage, or shrinkage.` });
    if (variance !== undefined && variance > 0) flags.push({ severity: 'warning', title: `Stock is over: ${product.name}`, detail: `Physical count is ${variance} unit${variance === 1 ? '' : 's'} above system stock. Review unrecorded receiving or count accuracy.` });
  }

  if (!inventoryChecks.some((check) => check.actualStock !== undefined)) flags.push({ severity: 'info', title: 'Physical stock counts needed', detail: 'Enter actual counts for suggested fast-moving or low-stock products to detect a real inventory variance.' });

  const metrics = { salesTotal, cashReceived: receipts.cash, bankReceived: receipts.bank_transfer, cardReceived: receipts.card, expenseTotal, expectedCash, countedCash, cashVariance, outstandingBalance, bankProofsMissing };
  const narrative = await aiNarrative(key, metrics, flags);
  return {
    date: key,
    metrics,
    inventoryChecks,
    flags,
    aiSummary: narrative.summary,
    actionItems: narrative.actionItems,
    limitations: ['Expected cash assumes recorded expenses were paid from the till because expenses do not yet store a payment method.', 'A possible unrecorded sale is only flagged after a physical stock count differs from the live system stock.'],
  };
}
