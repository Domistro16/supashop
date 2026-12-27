import { GoogleGenerativeAI } from '@google/generative-ai';
import { prisma } from '@server/prisma';
import { GEMINI_MODEL } from './gemini';

export type CashierPaymentMethod = 'cash' | 'bank_transfer' | 'card';
export type CashierPaymentType = 'full' | 'installment';

export type CashierDraft = {
  lines: Array<{ productId: string; quantity: number; discountPercent: number }>;
  customerId?: string;
  paymentType: CashierPaymentType;
  paymentMethod: CashierPaymentMethod;
  transferNotes?: string;
  installments: Array<{ amount: number; paymentMethod: CashierPaymentMethod; notes?: string }>;
  confidence: number;
  clarifications: string[];
};

const methodValues = new Set<CashierPaymentMethod>(['cash', 'bank_transfer', 'card']);
const typeValues = new Set<CashierPaymentType>(['full', 'installment']);

const numeric = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const extractJson = (text: string) => {
  const stripped = text.replace(/```json|```/gi, '').trim();
  const match = stripped.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('AI returned an unreadable sale draft. Please try phrasing the sale again.');
  return JSON.parse(match[0]) as Record<string, unknown>;
};

/**
 * Turns a free-form staff note into a safe, review-only sale draft.
 * The model receives only products and customers belonging to this shop; the
 * returned IDs are validated again before they leave this service.
 */
export async function draftSaleWithAi(shopId: string, instruction: string): Promise<CashierDraft> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('AI Cashier is not configured. Add GEMINI_API_KEY to the server environment.');

  const [products, customers] = await Promise.all([
    prisma.product.findMany({
      where: { shopId },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, stock: true, price: true, packSize: true, packName: true, categoryName: true },
      take: 500,
    }),
    prisma.customer.findMany({
      where: { shopId },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, name: true, phone: true, email: true },
      take: 300,
    }),
  ]);

  if (!products.length) throw new Error('This shop has no products yet, so AI Cashier cannot create a sale draft.');

  const catalog = products.map((product) => ({
    id: product.id,
    name: product.name,
    category: product.categoryName || 'Uncategorised',
    stock: product.stock,
    price: Number(product.price),
    packSize: product.packSize || 1,
    packName: product.packName || null,
  }));
  const customerList = customers.map((customer) => ({ id: customer.id, name: customer.name, phone: customer.phone, email: customer.email }));

  const prompt = `You are SupaShop AI Cashier. Convert a Nigerian shop staff member's sale note into a JSON DRAFT only. Never create data, never invent products or customers, and use only IDs from the supplied catalogues. If the instruction is ambiguous, omit the uncertain field and explain it in clarifications. Quantities are individual pieces, even if a product has a pack size. Do not infer a discount unless explicitly stated.

Return only one JSON object with exactly this shape:
{
  "lines": [{"productId":"catalog id", "quantity":1, "discountPercent":0}],
  "customerId":"customer id or null",
  "paymentType":"full or installment",
  "paymentMethod":"cash, bank_transfer, or card",
  "transferNotes":"string or null",
  "installments":[{"amount":0,"paymentMethod":"cash, bank_transfer, or card","notes":"string or null"}],
  "confidence":0.0,
  "clarifications":["questions or safety notes"]
}

PRODUCT CATALOGUE:
${JSON.stringify(catalog)}

CUSTOMERS:
${JSON.stringify(customerList)}

STAFF NOTE:
${instruction}`;

  const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({ model: GEMINI_MODEL });
  const result = await model.generateContent(prompt);
  const raw = extractJson(result.response.text());
  const productById = new Map(products.map((product) => [product.id, product]));
  const customerIds = new Set(customers.map((customer) => customer.id));
  const clarifications = Array.isArray(raw.clarifications)
    ? raw.clarifications.filter((value): value is string => typeof value === 'string').slice(0, 8)
    : [];

  const merged = new Map<string, { quantity: number; discountPercent: number }>();
  const rawLines = Array.isArray(raw.lines) ? raw.lines : [];
  for (const rawLine of rawLines) {
    if (!rawLine || typeof rawLine !== 'object') continue;
    const candidate = rawLine as Record<string, unknown>;
    const productId = typeof candidate.productId === 'string' ? candidate.productId : '';
    const product = productById.get(productId);
    if (!product) {
      clarifications.push('One product in the note was not recognised in this shop and was left out.');
      continue;
    }
    const requestedQuantity = Math.round(numeric(candidate.quantity) * 1000) / 1000;
    if (requestedQuantity <= 0) {
      clarifications.push(`${product.name} needs a quantity before this sale can be confirmed.`);
      continue;
    }
    const availableStock = Number(product.stock);
    const current = merged.get(product.id) || { quantity: 0, discountPercent: 0 };
    const desiredQuantity = Math.round((current.quantity + requestedQuantity) * 1000) / 1000;
    const quantity = Math.min(availableStock, desiredQuantity);
    if (desiredQuantity > availableStock) clarifications.push(`${product.name}: requested ${desiredQuantity}, but only ${availableStock} are available.`);
    const discountPercent = Math.max(0, Math.min(100, numeric(candidate.discountPercent)));
    merged.set(product.id, { quantity, discountPercent });
  }

  const paymentType = typeof raw.paymentType === 'string' && typeValues.has(raw.paymentType as CashierPaymentType)
    ? raw.paymentType as CashierPaymentType
    : 'full';
  const paymentMethod = typeof raw.paymentMethod === 'string' && methodValues.has(raw.paymentMethod as CashierPaymentMethod)
    ? raw.paymentMethod as CashierPaymentMethod
    : 'cash';
  const rawInstallments = Array.isArray(raw.installments) ? raw.installments : [];
  const installments = rawInstallments.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const installment = entry as Record<string, unknown>;
    const amount = numeric(installment.amount);
    const method = typeof installment.paymentMethod === 'string' && methodValues.has(installment.paymentMethod as CashierPaymentMethod)
      ? installment.paymentMethod as CashierPaymentMethod
      : 'cash';
    if (amount <= 0) return [];
    const notes = typeof installment.notes === 'string' ? installment.notes.trim().slice(0, 500) || undefined : undefined;
    return [{ amount, paymentMethod: method, notes }];
  });
  if (paymentType === 'installment' && !installments.length) clarifications.push('Installment payment was detected, but no initial payment amount was clear. Add it before confirming.');

  return {
    lines: [...merged.entries()].map(([productId, line]) => ({ productId, ...line })).filter((line) => line.quantity > 0),
    customerId: typeof raw.customerId === 'string' && customerIds.has(raw.customerId) ? raw.customerId : undefined,
    paymentType,
    paymentMethod,
    transferNotes: typeof raw.transferNotes === 'string' ? raw.transferNotes.trim().slice(0, 500) || undefined : undefined,
    installments,
    confidence: Math.max(0, Math.min(1, numeric(raw.confidence))),
    clarifications: [...new Set(clarifications)],
  };
}
