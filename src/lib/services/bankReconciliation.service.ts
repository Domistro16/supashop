import { prisma } from '@server/prisma';

export interface ParsedBankLine {
  transactionDate: Date;
  description: string;
  reference: string | null;
  direction: 'credit' | 'debit';
  amount: number;
  balance: number | null;
}

/**
 * RFC-4180 compliant single-line CSV/TSV splitter that respects quoted commas.
 */
function splitDelimitedLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseMoney(raw?: string): number | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/[₦NGNngn,\s]/g, '')
    .replace(/\(([^)]+)\)/, '-$1')
    .replace(/(CR|DR)$/i, '')
    .trim();
  if (!cleaned || cleaned === '-' || cleaned === '--') return null;
  const val = Number(cleaned);
  return Number.isFinite(val) ? val : null;
}

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

function parseStatementDate(raw?: string): Date | null {
  if (!raw) return null;
  const value = raw.trim().replace(/^"|"$/g, '');
  if (!value) return null;

  // ISO YYYY-MM-DD or YYYY/MM/DD
  const iso = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    const d = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
    if (!Number.isNaN(d.getTime())) return d;
  }

  // DD-MMM-YYYY or DD MMM YYYY (GTBank / Access / Zenith style: 14-Nov-2026)
  const dmyText = value.match(/^(\d{1,2})[\s-/]([A-Za-z]{3,9})[\s-/](\d{2,4})/);
  if (dmyText) {
    const m = MONTHS[dmyText[2].slice(0, 3).toLowerCase()];
    if (m !== undefined) {
      let yr = Number(dmyText[3]);
      if (yr < 100) yr += 2000;
      const d = new Date(yr, m, Number(dmyText[1]), 12, 0, 0);
      if (!Number.isNaN(d.getTime())) return d;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY (Nigerian default day-first)
  const dmyNum = value.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (dmyNum) {
    let day = Number(dmyNum[1]);
    let month = Number(dmyNum[2]);
    let yr = Number(dmyNum[3]);
    if (yr < 100) yr += 2000;
    if (month > 12 && day <= 12) {
      const tmp = day;
      day = month;
      month = tmp;
    }
    const d = new Date(yr, month - 1, day, 12, 0, 0);
    if (!Number.isNaN(d.getTime())) return d;
  }

  const fallback = new Date(value);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function findColumnIndex(headers: string[], aliases: string[]): number {
  const normalized = headers.map(normalizeHeader);
  for (const alias of aliases) {
    const exact = normalized.findIndex((h) => h === alias);
    if (exact !== -1) return exact;
  }
  for (const alias of aliases) {
    const partial = normalized.findIndex((h) => h.includes(alias));
    if (partial !== -1) return partial;
  }
  return -1;
}

/**
 * Parses CSV or TSV bank statement text from Nigerian & international banks
 * (GTBank, Access, Zenith, UBA, FirstBank, Kuda, Moniepoint, OPay, etc.).
 */
export function parseBankStatementCsv(rawText: string): ParsedBankLine[] {
  const lines = rawText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new Error('Statement file must have a header row and at least one transaction row.');
  }

  // Auto-detect delimiter (tab vs comma vs semicolon)
  const sample = lines.slice(0, 15).join('\n');
  const delimiter =
    (sample.match(/\t/g)?.length || 0) > (sample.match(/,/g)?.length || 0)
      ? '\t'
      : (sample.match(/;/g)?.length || 0) > (sample.match(/,/g)?.length || 0)
      ? ';'
      : ',';

  // Find the real header row (skipping bank cover metadata rows)
  let headerRowIndex = -1;
  let headers: string[] = [];

  for (let i = 0; i < Math.min(25, lines.length); i++) {
    const cols = splitDelimitedLine(lines[i], delimiter);
    if (cols.length < 3) continue;
    const norm = cols.map(normalizeHeader);
    const hasDate = norm.some((c) => c.includes('date'));
    const hasMoney = norm.some((c) =>
      ['credit', 'debit', 'amount', 'deposit', 'withdrawal', 'inflow', 'outflow', 'money in', 'money out'].some((k) =>
        c.includes(k)
      )
    );
    if (hasDate && hasMoney) {
      headerRowIndex = i;
      headers = cols;
      break;
    }
  }

  if (headerRowIndex === -1) {
    throw new Error(
      'Could not find Date and Amount/Credit/Debit columns. Export your bank statement as CSV with columns like Date, Description, Credit, Debit.'
    );
  }

  const dateCol = findColumnIndex(headers, ['transaction date', 'trans date', 'posting date', 'value date', 'date']);
  const descCol = findColumnIndex(headers, [
    'narration', 'description', 'remarks', 'transaction details', 'details', 'particulars', 'memo', 'beneficiary',
  ]);
  const refCol = findColumnIndex(headers, ['reference', 'ref', 'session id', 'transaction ref', 'trans ref', 'channel']);
  const creditCol = findColumnIndex(headers, ['credit', 'deposit', 'money in', 'inflow', 'cr', 'credit amount']);
  const debitCol = findColumnIndex(headers, ['debit', 'withdrawal', 'money out', 'outflow', 'dr', 'debit amount']);
  const amountCol = findColumnIndex(headers, ['amount', 'transaction amount', 'value']);
  const typeCol = findColumnIndex(headers, ['type', 'dr cr', 'drcr', 'direction', 'entry type']);
  const balanceCol = findColumnIndex(headers, ['balance', 'running balance', 'closing balance']);

  const parsed: ParsedBankLine[] = [];

  for (let i = headerRowIndex + 1; i < lines.length; i++) {
    const cols = splitDelimitedLine(lines[i], delimiter);
    if (cols.length < 3) continue;

    const txDate = parseStatementDate(cols[dateCol]);
    if (!txDate) continue;

    const description = (descCol >= 0 ? cols[descCol] : '') || (refCol >= 0 ? cols[refCol] : '') || 'Bank Transaction';
    const reference = refCol >= 0 && cols[refCol] ? cols[refCol].slice(0, 120) : null;
    const balance = balanceCol >= 0 ? parseMoney(cols[balanceCol]) : null;

    let direction: 'credit' | 'debit' | null = null;
    let amount = 0;

    if (creditCol >= 0 || debitCol >= 0) {
      const cr = creditCol >= 0 ? parseMoney(cols[creditCol]) : null;
      const dr = debitCol >= 0 ? parseMoney(cols[debitCol]) : null;
      if (cr && Math.abs(cr) > 0) {
        direction = 'credit';
        amount = Math.abs(cr);
      } else if (dr && Math.abs(dr) > 0) {
        direction = 'debit';
        amount = Math.abs(dr);
      }
    }

    if (!direction && amountCol >= 0) {
      const rawAmt = cols[amountCol] || '';
      const amt = parseMoney(rawAmt);
      if (amt !== null && Math.abs(amt) > 0) {
        const typeText = (typeCol >= 0 ? cols[typeCol] : '').toLowerCase();
        if (typeText.includes('cr') || typeText.includes('credit') || typeText.includes('in')) {
          direction = 'credit';
        } else if (typeText.includes('dr') || typeText.includes('debit') || typeText.includes('out')) {
          direction = 'debit';
        } else if (rawAmt.toUpperCase().endsWith('CR')) {
          direction = 'credit';
        } else if (rawAmt.toUpperCase().endsWith('DR') || amt < 0) {
          direction = 'debit';
        } else {
          direction = 'credit';
        }
        amount = Math.abs(amt);
      }
    }

    if (!direction || amount <= 0) continue;

    parsed.push({
      transactionDate: txDate,
      description: description.slice(0, 500),
      reference,
      direction,
      amount,
      balance,
    });
  }

  if (parsed.length === 0) {
    throw new Error('No valid transactions were found in the uploaded file. Check the date and amount formatting.');
  }

  return parsed;
}

function dayDiff(a: Date, b: Date): number {
  const ms = Math.abs(a.getTime() - b.getTime());
  return ms / (1000 * 60 * 60 * 24);
}

/**
 * Automatically matches BankStatementLines against SupaShop Installments, Sales, and Expenses.
 */
export async function runAutoMatchForUpload(shopId: string, uploadId: string) {
  const upload = await prisma.bankStatementUpload.findFirst({
    where: { id: uploadId, shopId },
    include: {
      lines: { orderBy: { transactionDate: 'asc' } },
    },
  });

  if (!upload) throw new Error('Statement upload not found');

  const dates = upload.lines.map((l) => l.transactionDate.getTime());
  if (dates.length === 0) return upload;

  const minDate = new Date(Math.min(...dates));
  minDate.setDate(minDate.getDate() - 3);
  const maxDate = new Date(Math.max(...dates));
  maxDate.setDate(maxDate.getDate() + 3);

  const [installments, legacySales, expenses] = await Promise.all([
    prisma.installment.findMany({
      where: {
        sale: { shopId },
        paymentMethod: { in: ['bank_transfer', 'card'] },
        createdAt: { gte: minDate, lte: maxDate },
        reconciledAt: null,
      },
      include: {
        sale: {
          select: {
            id: true,
            orderId: true,
            bankReference: true,
            customer: { select: { name: true } },
          },
        },
      },
    }),
    prisma.sale.findMany({
      where: {
        shopId,
        paymentMethod: { in: ['bank_transfer', 'card'] },
        installments: { none: {} },
        amountPaid: { gt: 0 },
        createdAt: { gte: minDate, lte: maxDate },
        reconciledAt: null,
      },
      select: {
        id: true,
        orderId: true,
        amountPaid: true,
        bankReference: true,
        createdAt: true,
        customer: { select: { name: true } },
      },
    }),
    prisma.expense.findMany({
      where: {
        shopId,
        paymentMethod: { in: ['bank_transfer', 'card'] },
        expenseDate: { gte: minDate, lte: maxDate },
        reconciledAt: null,
      },
      select: {
        id: true,
        category: true,
        amount: true,
        reference: true,
        note: true,
        expenseDate: true,
      },
    }),
  ]);

  const usedInstallments = new Set<string>();
  const usedSales = new Set<string>();
  const usedExpenses = new Set<string>();

  for (const line of upload.lines) {
    if (line.matchStatus !== 'unmatched') continue;

    const lineAmount = Number(line.amount);
    const haystack = `${line.description} ${line.reference || ''}`.toLowerCase();

    if (line.direction === 'credit') {
      let bestMatch: {
        type: 'installment' | 'sale';
        id: string;
        confidence: number;
        note: string;
      } | null = null;

      for (const inst of installments) {
        if (usedInstallments.has(inst.id)) continue;
        if (Math.abs(Number(inst.amount) - lineAmount) > 0.5) continue;
        const days = dayDiff(line.transactionDate, inst.createdAt);
        if (days > 3) continue;

        let confidence = days <= 1 ? 85 : 75;
        const refMatch =
          (inst.bankReference && haystack.includes(inst.bankReference.toLowerCase())) ||
          (inst.notes && inst.notes.length >= 4 && haystack.includes(inst.notes.toLowerCase())) ||
          haystack.includes(inst.sale.orderId.toLowerCase());
        if (refMatch) confidence = 98;

        const custName = inst.sale.customer?.name?.toLowerCase();
        if (custName && custName.split(/\s+/).some((tok) => tok.length >= 3 && haystack.includes(tok))) {
          confidence = Math.max(confidence, 92);
        }

        if (!bestMatch || confidence > bestMatch.confidence) {
          bestMatch = {
            type: 'installment',
            id: inst.id,
            confidence,
            note: `Auto-matched to Order #${inst.sale.orderId}${inst.sale.customer?.name ? ` (${inst.sale.customer.name})` : ''}`,
          };
        }
      }

      for (const sale of legacySales) {
        if (usedSales.has(sale.id)) continue;
        if (Math.abs(Number(sale.amountPaid) - lineAmount) > 0.5) continue;
        const days = dayDiff(line.transactionDate, sale.createdAt);
        if (days > 3) continue;

        let confidence = days <= 1 ? 85 : 75;
        if (
          (sale.bankReference && haystack.includes(sale.bankReference.toLowerCase())) ||
          haystack.includes(sale.orderId.toLowerCase())
        ) {
          confidence = 98;
        }
        const custName = sale.customer?.name?.toLowerCase();
        if (custName && custName.split(/\s+/).some((tok) => tok.length >= 3 && haystack.includes(tok))) {
          confidence = Math.max(confidence, 92);
        }

        if (!bestMatch || confidence > bestMatch.confidence) {
          bestMatch = {
            type: 'sale',
            id: sale.id,
            confidence,
            note: `Auto-matched to Order #${sale.orderId}${sale.customer?.name ? ` (${sale.customer.name})` : ''}`,
          };
        }
      }

      if (bestMatch) {
        await prisma.bankStatementLine.update({
          where: { id: line.id },
          data: {
            matchStatus: 'matched',
            matchedEntityType: bestMatch.type,
            matchedEntityId: bestMatch.id,
            matchConfidence: bestMatch.confidence,
            matchNote: bestMatch.note,
          },
        });
        if (bestMatch.type === 'installment') {
          usedInstallments.add(bestMatch.id);
          await prisma.installment.update({ where: { id: bestMatch.id }, data: { reconciledAt: new Date() } });
        } else {
          usedSales.add(bestMatch.id);
          await prisma.sale.update({ where: { id: bestMatch.id }, data: { reconciledAt: new Date() } });
        }
      }
    } else if (line.direction === 'debit') {
      let bestExp: { id: string; confidence: number; note: string } | null = null;
      for (const exp of expenses) {
        if (usedExpenses.has(exp.id)) continue;
        if (Math.abs(Number(exp.amount) - lineAmount) > 0.5) continue;
        const days = dayDiff(line.transactionDate, exp.expenseDate);
        if (days > 3) continue;

        let confidence = days <= 1 ? 84 : 74;
        if (exp.reference && haystack.includes(exp.reference.toLowerCase())) confidence = 98;
        if (exp.category && haystack.includes(exp.category.toLowerCase())) confidence = Math.max(confidence, 90);

        if (!bestExp || confidence > bestExp.confidence) {
          bestExp = {
            id: exp.id,
            confidence,
            note: `Auto-matched to Expense: ${exp.category}`,
          };
        }
      }

      if (bestExp) {
        usedExpenses.add(bestExp.id);
        await prisma.bankStatementLine.update({
          where: { id: line.id },
          data: {
            matchStatus: 'matched',
            matchedEntityType: 'expense',
            matchedEntityId: bestExp.id,
            matchConfidence: bestExp.confidence,
            matchNote: bestExp.note,
          },
        });
        await prisma.expense.update({ where: { id: bestExp.id }, data: { reconciledAt: new Date() } });
      }
    }
  }

  return recalculateUploadCounts(uploadId);
}

export async function recalculateUploadCounts(uploadId: string) {
  const lines = await prisma.bankStatementLine.findMany({
    where: { uploadId },
    select: { matchStatus: true },
  });
  const matchedCount = lines.filter((l) => l.matchStatus === 'matched' || l.matchStatus === 'expense_logged').length;
  const unmatchedCount = lines.filter((l) => l.matchStatus === 'unmatched' || l.matchStatus === 'flagged').length;
  const status = unmatchedCount === 0 && lines.length > 0 ? 'completed' : 'in_progress';

  return prisma.bankStatementUpload.update({
    where: { id: uploadId },
    data: { matchedCount, unmatchedCount, status },
  });
}

/**
 * Returns full upload detail + unmatched SupaShop bank/POS payments in the same period
 * (critical for catching fake transfer alerts or unreceived settlements) + manual match candidates.
 */
export async function getUploadWorkspace(shopId: string, uploadId: string) {
  const upload = await prisma.bankStatementUpload.findFirst({
    where: { id: uploadId, shopId },
    include: {
      uploadedBy: { select: { id: true, name: true } },
      lines: { orderBy: { transactionDate: 'desc' } },
    },
  });

  if (!upload) return null;

  const start = upload.periodStart ? new Date(upload.periodStart) : new Date(Date.now() - 35 * 86400000);
  start.setDate(start.getDate() - 2);
  const end = upload.periodEnd ? new Date(upload.periodEnd) : new Date();
  end.setDate(end.getDate() + 2);

  const [unreconciledInstallments, unreconciledLegacySales, unreconciledExpenses] = await Promise.all([
    prisma.installment.findMany({
      where: {
        sale: { shopId },
        paymentMethod: { in: ['bank_transfer', 'card'] },
        createdAt: { gte: start, lte: end },
        reconciledAt: null,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        sale: {
          select: {
            id: true,
            orderId: true,
            customer: { select: { name: true, phone: true } },
          },
        },
      },
    }),
    prisma.sale.findMany({
      where: {
        shopId,
        paymentMethod: { in: ['bank_transfer', 'card'] },
        installments: { none: {} },
        amountPaid: { gt: 0 },
        createdAt: { gte: start, lte: end },
        reconciledAt: null,
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        orderId: true,
        amountPaid: true,
        paymentMethod: true,
        bankReference: true,
        createdAt: true,
        customer: { select: { name: true, phone: true } },
      },
    }),
    prisma.expense.findMany({
      where: {
        shopId,
        paymentMethod: { in: ['bank_transfer', 'card'] },
        expenseDate: { gte: start, lte: end },
        reconciledAt: null,
      },
      orderBy: { expenseDate: 'desc' },
      select: {
        id: true,
        category: true,
        amount: true,
        reference: true,
        note: true,
        expenseDate: true,
      },
    }),
  ]);

  const missingInBank = [
    ...unreconciledInstallments.map((inst) => ({
      entityType: 'installment' as const,
      entityId: inst.id,
      orderId: inst.sale.orderId,
      date: inst.createdAt.toISOString(),
      amount: Number(inst.amount),
      paymentMethod: inst.paymentMethod,
      customerName: inst.sale.customer?.name || 'Walk-in customer',
      reference: inst.bankReference || inst.notes || null,
    })),
    ...unreconciledLegacySales.map((sale) => ({
      entityType: 'sale' as const,
      entityId: sale.id,
      orderId: sale.orderId,
      date: sale.createdAt.toISOString(),
      amount: Number(sale.amountPaid),
      paymentMethod: sale.paymentMethod || 'bank_transfer',
      customerName: sale.customer?.name || 'Walk-in customer',
      reference: sale.bankReference || null,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const unmatchedExpenses = unreconciledExpenses.map((e) => ({
    entityType: 'expense' as const,
    entityId: e.id,
    date: e.expenseDate.toISOString(),
    amount: Number(e.amount),
    category: e.category,
    reference: e.reference || e.note || null,
  }));

  return {
    upload,
    missingInBank,
    unmatchedExpenses,
  };
}
