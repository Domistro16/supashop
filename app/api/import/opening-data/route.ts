import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';
import { canApproveInventoryChange } from '@server/services/shopAccess.service';
import { recordStockMovement } from '@server/services/inventoryLedger.service';

interface ImportSupplier {
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
}

interface ImportProduct {
  name: string;
  categoryName?: string;
  price: number;
  costPrice?: number;
  stock?: number;
  unitLabel?: string;
  allowDecimalQty?: boolean;
  barcode?: string;
  supplierName?: string;
}

interface ImportCompany {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
  creditApproved?: boolean;
  creditLimit?: number;
  creditDueDays?: number;
  openingBalance?: number;
  openingBalanceDate?: string;
  openingBalanceNote?: string;
}

interface ImportOrderItem {
  productName: string;
  quantity: number;
  unitPrice?: number;
  costPrice?: number;
}

interface ImportOrder {
  orderId?: string;
  date?: string;
  companyName?: string;
  customerName?: string;
  paymentStatus?: string;
  amountPaid?: number;
  paymentMethod?: string;
  notes?: string;
  creditDueDate?: string;
  deductStock?: boolean;
  items?: ImportOrderItem[];
  totalAmount?: number;
}

interface ImportExpense {
  date?: string;
  category: string;
  amount: number;
  paymentMethod?: string;
  reference?: string;
  note?: string;
}

interface OpeningDataPayload {
  dryRun?: boolean;
  suppliers?: ImportSupplier[];
  products?: ImportProduct[];
  companies?: ImportCompany[];
  customers?: ImportCompany[];
  orders?: ImportOrder[];
  expenses?: ImportExpense[];
}

const DECIMAL_UNITS = new Set(['kg', 'g', 'lb', 'lbs', 'ltr', 'l', 'ton', 'tonne']);

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function normKey(value: string | null | undefined): string {
  return (value || '').trim().toLowerCase();
}

function slugify(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24) || 'ACCT';
}

function parseDateSafe(input?: string): Date {
  if (!input) return new Date();
  const parsed = new Date(input);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function normalizePaymentMethod(method?: string): string {
  const m = normKey(method);
  if (!m) return 'bank_transfer';
  if (m.includes('cash')) return 'cash';
  if (m.includes('card') || m.includes('pos')) return 'card';
  if (m.includes('transfer') || m.includes('bank')) return 'bank_transfer';
  if (m.includes('credit')) return 'credit';
  return m.slice(0, 32);
}

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAuth(request);
    if (!auth.user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const shopId = getShopId(request);
    if (!shopId) {
      return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    }

    const allowed = await canApproveInventoryChange(shopId, auth.user.id);
    if (!allowed) {
      return NextResponse.json(
        { error: 'Only the shop owner or a manager can run bulk opening data imports' },
        { status: 403 }
      );
    }

    const body = (await request.json()) as OpeningDataPayload;
    const dryRun = Boolean(body.dryRun);
    const suppliersInput = Array.isArray(body.suppliers) ? body.suppliers : [];
    const productsInput = Array.isArray(body.products) ? body.products : [];
    const companiesInput = [
      ...(Array.isArray(body.companies) ? body.companies : []),
      ...(Array.isArray(body.customers) ? body.customers : []),
    ];
    const ordersInput = Array.isArray(body.orders) ? body.orders : [];
    const expensesInput = Array.isArray(body.expenses) ? body.expenses : [];

    if (
      suppliersInput.length === 0 &&
      productsInput.length === 0 &&
      companiesInput.length === 0 &&
      ordersInput.length === 0 &&
      expensesInput.length === 0
    ) {
      return NextResponse.json(
        { error: 'Provide at least one supplier, product, company, order, or expense to import' },
        { status: 400 }
      );
    }

    const errors: string[] = [];
    const warnings: string[] = [];

    // Pre-fetch existing records for dry-run diffing & idempotency
    const [existingSuppliers, existingProducts, existingCustomers, existingSales, existingExpenses] =
      await Promise.all([
        prisma.supplier.findMany({ where: { shopId }, select: { id: true, name: true } }),
        prisma.product.findMany({
          where: { shopId },
          select: { id: true, name: true, stock: true, price: true, costPrice: true, unitLabel: true },
        }),
        prisma.customer.findMany({
          where: { shopId },
          select: { id: true, name: true, phone: true },
        }),
        prisma.sale.findMany({
          where: { shopId },
          select: { id: true, orderId: true },
        }),
        prisma.expense.findMany({
          where: { shopId },
          select: { id: true, category: true, amount: true, expenseDate: true, note: true },
        }),
      ]);

    const supplierMap = new Map(existingSuppliers.map((s) => [normKey(s.name), s]));
    const productMap = new Map(existingProducts.map((p) => [normKey(p.name), p]));
    const customerMap = new Map(existingCustomers.map((c) => [normKey(c.name), c]));
    const existingOrderIds = new Set(existingSales.map((s) => s.orderId));
    const existingExpenseSigs = new Set(
      existingExpenses.map(
        (e) =>
          `${e.expenseDate.toISOString().slice(0, 10)}|${normKey(e.category)}|${round2(Number(e.amount))}|${normKey(e.note)}`
      )
    );

    const shopPrefix = shopId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();

    // Validate rows and build summary
    const summary = {
      dryRun,
      suppliers: { create: 0, update: 0 },
      products: { create: 0, update: 0, totalStockQty: 0, totalInventoryValue: 0 },
      companies: { create: 0, update: 0, openingBalancesCreated: 0, openingBalancesSkipped: 0 },
      orders: { create: 0, skip: 0, totalAmount: 0, totalPaid: 0, totalOutstanding: 0 },
      expenses: { create: 0, skip: 0, totalAmount: 0 },
      errors,
      warnings,
    };

    const seenSupplierNames = new Set<string>();
    for (let i = 0; i < suppliersInput.length; i++) {
      const s = suppliersInput[i];
      if (!s?.name?.trim()) {
        errors.push(`Supplier #${i + 1}: name is required`);
        continue;
      }
      const key = normKey(s.name);
      if (seenSupplierNames.has(key)) continue;
      seenSupplierNames.add(key);
      if (supplierMap.has(key)) summary.suppliers.update += 1;
      else summary.suppliers.create += 1;
    }

    const seenProductNames = new Set<string>();
    const plannedProductPrices = new Map<string, { price: number; costPrice: number }>();
    for (const [key, p] of productMap.entries()) {
      plannedProductPrices.set(key, { price: Number(p.price), costPrice: Number(p.costPrice || 0) });
    }

    for (let i = 0; i < productsInput.length; i++) {
      const p = productsInput[i];
      if (!p?.name?.trim()) {
        errors.push(`Product #${i + 1}: name is required`);
        continue;
      }
      const price = Number(p.price);
      if (!Number.isFinite(price) || price < 0) {
        errors.push(`Product "${p.name}": valid non-negative price is required`);
        continue;
      }
      const stock = p.stock !== undefined ? round3(Number(p.stock)) : 0;
      if (!Number.isFinite(stock) || stock < 0) {
        errors.push(`Product "${p.name}": stock must be a non-negative number`);
        continue;
      }
      const costPrice = p.costPrice !== undefined ? Number(p.costPrice) : 0;
      if (!Number.isFinite(costPrice) || costPrice < 0) {
        errors.push(`Product "${p.name}": costPrice must be a non-negative number`);
        continue;
      }

      const key = normKey(p.name);
      if (seenProductNames.has(key)) {
        warnings.push(`Duplicate product "${p.name}" in import file — last entry will be used`);
      } else {
        seenProductNames.add(key);
        if (productMap.has(key)) summary.products.update += 1;
        else summary.products.create += 1;
      }

      plannedProductPrices.set(key, { price, costPrice });
      summary.products.totalStockQty = round3(summary.products.totalStockQty + stock);
      summary.products.totalInventoryValue = round2(
        summary.products.totalInventoryValue + stock * (costPrice > 0 ? costPrice : price)
      );
    }

    const seenCompanyNames = new Set<string>();
    for (let i = 0; i < companiesInput.length; i++) {
      const c = companiesInput[i];
      if (!c?.name?.trim()) {
        errors.push(`Company #${i + 1}: name is required`);
        continue;
      }
      const key = normKey(c.name);
      if (!seenCompanyNames.has(key)) {
        seenCompanyNames.add(key);
        if (customerMap.has(key)) summary.companies.update += 1;
        else summary.companies.create += 1;
      }

      const openingBalance = c.openingBalance !== undefined ? round2(Number(c.openingBalance)) : 0;
      if (!Number.isFinite(openingBalance) || openingBalance < 0) {
        errors.push(`Company "${c.name}": openingBalance must be a non-negative number`);
        continue;
      }
      if (openingBalance > 0) {
        const openOrderId = `OPEN-${shopPrefix}-${slugify(c.name)}`;
        if (existingOrderIds.has(openOrderId)) {
          summary.companies.openingBalancesSkipped += 1;
          warnings.push(`Opening balance for "${c.name}" (${openOrderId}) already exists — will skip`);
        } else {
          summary.companies.openingBalancesCreated += 1;
          summary.orders.totalOutstanding = round2(summary.orders.totalOutstanding + openingBalance);
        }
      }
    }

    const seenImportOrderIds = new Set<string>();
    for (let i = 0; i < ordersInput.length; i++) {
      const o = ordersInput[i];
      const items = Array.isArray(o.items) ? o.items : [];
      const orderDate = parseDateSafe(o.date);
      const companyName = (o.companyName || o.customerName || '').trim();
      const orderId = o.orderId?.trim()
        ? o.orderId.trim()
        : `IMP-${shopPrefix}-${orderDate.toISOString().slice(0, 10).replace(/-/g, '')}-${String(i + 1).padStart(3, '0')}`;

      if (existingOrderIds.has(orderId) || seenImportOrderIds.has(orderId)) {
        summary.orders.skip += 1;
        warnings.push(`Order "${orderId}" already exists — will skip`);
        continue;
      }
      seenImportOrderIds.add(orderId);

      let computedTotal = 0;
      if (items.length > 0) {
        for (let j = 0; j < items.length; j++) {
          const item = items[j];
          if (!item?.productName?.trim()) {
            errors.push(`Order "${orderId}" item #${j + 1}: productName is required`);
            continue;
          }
          const qty = round3(Number(item.quantity));
          if (!Number.isFinite(qty) || qty <= 0) {
            errors.push(`Order "${orderId}" item "${item.productName}": quantity must be > 0`);
            continue;
          }
          const knownPrice = plannedProductPrices.get(normKey(item.productName))?.price;
          const unitPrice = item.unitPrice !== undefined ? Number(item.unitPrice) : knownPrice ?? 0;
          if (!Number.isFinite(unitPrice) || unitPrice < 0) {
            errors.push(`Order "${orderId}" item "${item.productName}": invalid unitPrice`);
            continue;
          }
          if (knownPrice === undefined && item.unitPrice === undefined) {
            warnings.push(`Order "${orderId}": "${item.productName}" not in products list and has no unitPrice (defaulting to 0)`);
          }
          computedTotal += qty * unitPrice;
        }
      } else if (o.totalAmount !== undefined && Number(o.totalAmount) > 0) {
        computedTotal = Number(o.totalAmount);
      } else {
        errors.push(`Order "${orderId}": must include items or a positive totalAmount`);
        continue;
      }

      const totalAmount = round2(computedTotal);
      const statusNorm = normKey(o.paymentStatus);
      let amountPaid = o.amountPaid !== undefined ? round2(Number(o.amountPaid)) : NaN;
      if (!Number.isFinite(amountPaid)) {
        if (statusNorm === 'unpaid' || statusNorm === 'credit' || statusNorm === 'pending') {
          amountPaid = 0;
        } else {
          amountPaid = totalAmount;
        }
      }
      amountPaid = Math.max(0, Math.min(totalAmount, amountPaid));
      const outstanding = round2(Math.max(0, totalAmount - amountPaid));

      if (companyName && !customerMap.has(normKey(companyName)) && !seenCompanyNames.has(normKey(companyName))) {
        warnings.push(`Order "${orderId}": company "${companyName}" will be auto-created`);
        seenCompanyNames.add(normKey(companyName));
        summary.companies.create += 1;
      }

      summary.orders.create += 1;
      summary.orders.totalAmount = round2(summary.orders.totalAmount + totalAmount);
      summary.orders.totalPaid = round2(summary.orders.totalPaid + amountPaid);
      summary.orders.totalOutstanding = round2(summary.orders.totalOutstanding + outstanding);
    }

    for (let i = 0; i < expensesInput.length; i++) {
      const e = expensesInput[i];
      if (!e?.category?.trim()) {
        errors.push(`Expense #${i + 1}: category is required`);
        continue;
      }
      const amount = round2(Number(e.amount));
      if (!Number.isFinite(amount) || amount <= 0) {
        errors.push(`Expense #${i + 1} ("${e.category}"): amount must be > 0`);
        continue;
      }
      const dateStr = parseDateSafe(e.date).toISOString().slice(0, 10);
      const sig = `${dateStr}|${normKey(e.category)}|${amount}|${normKey(e.note)}`;
      if (existingExpenseSigs.has(sig)) {
        summary.expenses.skip += 1;
        warnings.push(`Expense "${e.category}" on ${dateStr} (${amount}) already exists — will skip`);
        continue;
      }
      existingExpenseSigs.add(sig);
      summary.expenses.create += 1;
      summary.expenses.totalAmount = round2(summary.expenses.totalAmount + amount);
    }

    if (errors.length > 0) {
      return NextResponse.json(
        { error: `Validation failed with ${errors.length} issue(s)`, summary },
        { status: 400 }
      );
    }

    if (dryRun) {
      return NextResponse.json({ ok: true, summary });
    }

    // Execute full import inside a single transaction
    const staffId = auth.user.id;
    const touchedCustomerIds = new Set<string>();

    const result = await prisma.$transaction(
      async (tx) => {
        const liveSupplierIds = new Map<string, string>(
          existingSuppliers.map((s) => [normKey(s.name), s.id])
        );
        const liveProducts = new Map<
          string,
          { id: string; stock: number; price: number; costPrice: number }
        >(
          existingProducts.map((p) => [
            normKey(p.name),
            { id: p.id, stock: Number(p.stock), price: Number(p.price), costPrice: Number(p.costPrice || 0) },
          ])
        );
        const liveCustomerIds = new Map<string, string>(
          existingCustomers.map((c) => [normKey(c.name), c.id])
        );

        let suppliersCreated = 0;
        let suppliersUpdated = 0;
        for (const s of suppliersInput) {
          const name = s.name.trim();
          const key = normKey(name);
          const existingId = liveSupplierIds.get(key);
          if (existingId) {
            await tx.supplier.update({
              where: { id: existingId },
              data: {
                ...(s.contactPerson !== undefined && { contactPerson: s.contactPerson.trim() || null }),
                ...(s.phone !== undefined && { phone: s.phone.trim() || null }),
                ...(s.email !== undefined && { email: s.email.trim() || null }),
                ...(s.address !== undefined && { address: s.address.trim() || null }),
                ...(s.notes !== undefined && { notes: s.notes.trim() || null }),
              },
            });
            suppliersUpdated += 1;
          } else {
            const created = await tx.supplier.create({
              data: {
                shopId,
                name,
                contactPerson: s.contactPerson?.trim() || null,
                phone: s.phone?.trim() || null,
                email: s.email?.trim() || null,
                address: s.address?.trim() || null,
                notes: s.notes?.trim() || null,
              },
            });
            liveSupplierIds.set(key, created.id);
            suppliersCreated += 1;
          }
        }

        let productsCreated = 0;
        let productsUpdated = 0;
        for (const p of productsInput) {
          const name = p.name.trim();
          const key = normKey(name);
          const unitLabel = (p.unitLabel || 'kg').trim().slice(0, 24) || 'kg';
          const allowDecimalQty =
            typeof p.allowDecimalQty === 'boolean'
              ? p.allowDecimalQty
              : DECIMAL_UNITS.has(unitLabel.toLowerCase());
          const stock = p.stock !== undefined ? round3(Number(p.stock)) : 0;
          const price = round2(Number(p.price));
          const costPrice = p.costPrice !== undefined ? round2(Number(p.costPrice)) : null;
          const supplierId = p.supplierName ? liveSupplierIds.get(normKey(p.supplierName)) || null : null;

          const existing = liveProducts.get(key);
          if (existing) {
            const delta = round3(stock - existing.stock);
            await tx.product.update({
              where: { id: existing.id },
              data: {
                price,
                ...(costPrice !== null && { costPrice }),
                ...(p.categoryName !== undefined && { categoryName: p.categoryName.trim() || null }),
                ...(p.barcode !== undefined && { barcode: p.barcode.trim() || null }),
                ...(supplierId && { supplierId }),
                unitLabel,
                allowDecimalQty,
                ...(p.stock !== undefined && { stock }),
              },
            });
            if (p.stock !== undefined && Math.abs(delta) > 0.0001) {
              await recordStockMovement(tx, {
                shopId,
                productId: existing.id,
                quantityDelta: delta,
                movementType: 'adjustment',
                referenceType: 'bulk_import',
                referenceId: `import-${Date.now()}`,
                notes: 'Opening stock imported from books',
                createdById: staffId,
              });
            }
            liveProducts.set(key, {
              id: existing.id,
              stock: p.stock !== undefined ? stock : existing.stock,
              price,
              costPrice: costPrice ?? existing.costPrice,
            });
            productsUpdated += 1;
          } else {
            const created = await tx.product.create({
              data: {
                shopId,
                name,
                categoryName: p.categoryName?.trim() || null,
                price,
                costPrice,
                stock,
                unitLabel,
                allowDecimalQty,
                barcode: p.barcode?.trim() || null,
                supplierId,
              },
            });
            if (stock > 0) {
              await recordStockMovement(tx, {
                shopId,
                productId: created.id,
                quantityDelta: stock,
                movementType: 'adjustment',
                referenceType: 'bulk_import',
                referenceId: created.id,
                notes: 'Opening stock imported from books',
                createdById: staffId,
              });
            }
            liveProducts.set(key, {
              id: created.id,
              stock,
              price,
              costPrice: costPrice ?? 0,
            });
            productsCreated += 1;
          }
        }

        let companiesCreated = 0;
        let companiesUpdated = 0;
        let openingBalancesCreated = 0;

        for (const c of companiesInput) {
          const name = c.name.trim();
          const key = normKey(name);
          const creditLimit = c.creditLimit !== undefined ? round2(Math.max(0, Number(c.creditLimit))) : 0;
          const creditDueDays =
            c.creditDueDays !== undefined && Number.isFinite(Number(c.creditDueDays))
              ? Math.max(1, Math.round(Number(c.creditDueDays)))
              : 14;
          const creditApproved =
            typeof c.creditApproved === 'boolean'
              ? c.creditApproved
              : creditLimit > 0 || (c.openingBalance !== undefined && Number(c.openingBalance) > 0);

          let customerId = liveCustomerIds.get(key);
          if (customerId) {
            await tx.customer.update({
              where: { id: customerId },
              data: {
                ...(c.phone !== undefined && { phone: c.phone.trim() || null }),
                ...(c.email !== undefined && { email: c.email.trim() || null }),
                ...(c.address !== undefined && { address: c.address.trim() || null }),
                ...(c.notes !== undefined && { notes: c.notes.trim() || null }),
                creditApproved,
                ...(c.creditLimit !== undefined && { creditLimit }),
                ...(c.creditDueDays !== undefined && { creditDueDays }),
              },
            });
            companiesUpdated += 1;
          } else {
            const created = await tx.customer.create({
              data: {
                shopId,
                name,
                phone: c.phone?.trim() || null,
                email: c.email?.trim() || null,
                address: c.address?.trim() || null,
                notes: c.notes?.trim() || null,
                tags: ['corporate'],
                creditApproved,
                creditLimit,
                creditDueDays,
              },
            });
            customerId = created.id;
            liveCustomerIds.set(key, customerId);
            companiesCreated += 1;
          }

          const openingBalance = c.openingBalance !== undefined ? round2(Number(c.openingBalance)) : 0;
          if (openingBalance > 0) {
            const openOrderId = `OPEN-${shopPrefix}-${slugify(name)}`;
            if (!existingOrderIds.has(openOrderId)) {
              const openDate = parseDateSafe(c.openingBalanceDate);
              const dueDate = new Date(openDate.getTime() + creditDueDays * 24 * 60 * 60 * 1000);
              await tx.sale.create({
                data: {
                  orderId: openOrderId,
                  shopId,
                  staffId,
                  customerId,
                  totalAmount: openingBalance,
                  amountPaid: 0,
                  outstandingBalance: openingBalance,
                  paymentStatus: 'unpaid',
                  paymentType: 'credit',
                  paymentMethod: 'credit',
                  orderStatus: 'completed',
                  creditDueDate: dueDate,
                  customerNote:
                    c.openingBalanceNote?.trim() || 'Opening balance brought forward from physical ledger',
                  createdAt: openDate,
                },
              });
              existingOrderIds.add(openOrderId);
              touchedCustomerIds.add(customerId);
              openingBalancesCreated += 1;
            }
          }
        }

        let ordersCreated = 0;
        let ordersSkipped = 0;

        for (let i = 0; i < ordersInput.length; i++) {
          const o = ordersInput[i];
          const orderDate = parseDateSafe(o.date);
          const orderId = o.orderId?.trim()
            ? o.orderId.trim()
            : `IMP-${shopPrefix}-${orderDate.toISOString().slice(0, 10).replace(/-/g, '')}-${String(i + 1).padStart(3, '0')}`;

          if (existingOrderIds.has(orderId)) {
            ordersSkipped += 1;
            continue;
          }

          const companyName = (o.companyName || o.customerName || '').trim();
          let customerId: string | null = null;
          if (companyName) {
            const cKey = normKey(companyName);
            customerId = liveCustomerIds.get(cKey) || null;
            if (!customerId) {
              const createdCustomer = await tx.customer.create({
                data: {
                  shopId,
                  name: companyName,
                  tags: ['corporate'],
                  creditApproved: true,
                  creditDueDays: 14,
                },
              });
              customerId = createdCustomer.id;
              liveCustomerIds.set(cKey, customerId);
              companiesCreated += 1;
            }
          }

          const resolvedItems: Array<{
            productId: string;
            quantity: number;
            price: number;
            costPrice: number;
          }> = [];

          let computedTotal = 0;
          const items = Array.isArray(o.items) ? o.items : [];
          for (const item of items) {
            const pName = item.productName.trim();
            const pKey = normKey(pName);
            let prod = liveProducts.get(pKey);
            const qty = round3(Number(item.quantity));
            const unitPrice = round2(
              item.unitPrice !== undefined ? Number(item.unitPrice) : prod?.price ?? 0
            );
            const unitCost = round2(
              item.costPrice !== undefined ? Number(item.costPrice) : prod?.costPrice ?? 0
            );

            if (!prod) {
              const createdProd = await tx.product.create({
                data: {
                  shopId,
                  name: pName,
                  price: unitPrice,
                  costPrice: unitCost > 0 ? unitCost : null,
                  stock: 0,
                  unitLabel: 'kg',
                  allowDecimalQty: true,
                },
              });
              prod = { id: createdProd.id, stock: 0, price: unitPrice, costPrice: unitCost };
              liveProducts.set(pKey, prod);
              productsCreated += 1;
            }

            resolvedItems.push({
              productId: prod.id,
              quantity: qty,
              price: unitPrice,
              costPrice: unitCost,
            });
            computedTotal += qty * unitPrice;
          }

          const totalAmount = round2(
            resolvedItems.length > 0 ? computedTotal : Number(o.totalAmount || 0)
          );
          const statusNorm = normKey(o.paymentStatus);
          let amountPaid = o.amountPaid !== undefined ? round2(Number(o.amountPaid)) : NaN;
          if (!Number.isFinite(amountPaid)) {
            amountPaid =
              statusNorm === 'unpaid' || statusNorm === 'credit' || statusNorm === 'pending'
                ? 0
                : totalAmount;
          }
          amountPaid = Math.max(0, Math.min(totalAmount, amountPaid));
          const outstandingBalance = round2(Math.max(0, totalAmount - amountPaid));
          const paymentStatus =
            outstandingBalance <= 0.01
              ? 'completed'
              : amountPaid > 0
                ? 'partial'
                : 'unpaid';
          const paymentType =
            paymentStatus === 'completed'
              ? 'full'
              : paymentStatus === 'partial'
                ? 'installment'
                : 'credit';
          const paymentMethod = normalizePaymentMethod(
            o.paymentMethod || (paymentStatus === 'unpaid' ? 'credit' : 'bank_transfer')
          );

          const createdSale = await tx.sale.create({
            data: {
              orderId,
              shopId,
              staffId,
              customerId,
              totalAmount,
              amountPaid,
              outstandingBalance,
              paymentStatus,
              paymentType,
              paymentMethod,
              orderStatus: 'completed',
              creditDueDate: o.creditDueDate
                ? parseDateSafe(o.creditDueDate)
                : outstandingBalance > 0
                  ? new Date(orderDate.getTime() + 14 * 24 * 60 * 60 * 1000)
                  : null,
              customerNote: o.notes?.trim() || 'Imported from physical ledger',
              createdAt: orderDate,
              stockDeductedAt: o.deductStock ? orderDate : null,
              saleItems:
                resolvedItems.length > 0
                  ? {
                      create: resolvedItems.map((it) => ({
                        productId: it.productId,
                        quantity: it.quantity,
                        price: it.price,
                        costPrice: it.costPrice,
                      })),
                    }
                  : undefined,
            },
          });

          if (amountPaid > 0 && outstandingBalance > 0) {
            await tx.installment.create({
              data: {
                saleId: createdSale.id,
                amount: amountPaid,
                paymentMethod: paymentMethod === 'credit' ? 'bank_transfer' : paymentMethod,
                notes: 'Initial payment imported from books',
                createdAt: orderDate,
              },
            });
          }

          if (o.deductStock && resolvedItems.length > 0) {
            for (const it of resolvedItems) {
              await tx.product.update({
                where: { id: it.productId },
                data: { stock: { decrement: it.quantity } },
              });
              await recordStockMovement(tx, {
                shopId,
                productId: it.productId,
                quantityDelta: -it.quantity,
                movementType: 'sale',
                referenceType: 'sale',
                referenceId: createdSale.id,
                notes: `Imported order ${orderId}`,
                createdById: staffId,
              });
            }
          }

          existingOrderIds.add(orderId);
          if (customerId) touchedCustomerIds.add(customerId);
          ordersCreated += 1;
        }

        // Recalculate totalSpent, visitCount, lastVisit for every affected customer
        for (const customerId of touchedCustomerIds) {
          const agg = await tx.sale.aggregate({
            where: { shopId, customerId },
            _sum: { totalAmount: true },
            _count: { id: true },
            _max: { createdAt: true },
          });
          await tx.customer.update({
            where: { id: customerId },
            data: {
              totalSpent: Number(agg._sum.totalAmount || 0),
              visitCount: agg._count.id,
              lastVisit: agg._max.createdAt || null,
            },
          });
        }

        let expensesCreated = 0;
        let expensesSkipped = 0;
        const freshExpenseSigs = new Set(
          existingExpenses.map(
            (e) =>
              `${e.expenseDate.toISOString().slice(0, 10)}|${normKey(e.category)}|${round2(Number(e.amount))}|${normKey(e.note)}`
          )
        );

        for (const e of expensesInput) {
          const expDate = parseDateSafe(e.date);
          const amount = round2(Number(e.amount));
          const category = e.category.trim().slice(0, 80);
          const note = e.note?.trim() || null;
          const sig = `${expDate.toISOString().slice(0, 10)}|${normKey(category)}|${amount}|${normKey(note)}`;
          if (freshExpenseSigs.has(sig)) {
            expensesSkipped += 1;
            continue;
          }
          await tx.expense.create({
            data: {
              shopId,
              category,
              amount,
              paymentMethod: normalizePaymentMethod(e.paymentMethod || 'cash'),
              reference: e.reference?.trim() || null,
              note,
              paidBy: staffId,
              expenseDate: expDate,
            },
          });
          freshExpenseSigs.add(sig);
          expensesCreated += 1;
        }

        await tx.activityLog.create({
          data: {
            shopId,
            staffId,
            action: 'bulk_opening_import',
            details: {
              suppliersCreated,
              suppliersUpdated,
              productsCreated,
              productsUpdated,
              companiesCreated,
              companiesUpdated,
              openingBalancesCreated,
              ordersCreated,
              ordersSkipped,
              expensesCreated,
              expensesSkipped,
            },
          },
        });

        return {
          suppliersCreated,
          suppliersUpdated,
          productsCreated,
          productsUpdated,
          companiesCreated,
          companiesUpdated,
          openingBalancesCreated,
          ordersCreated,
          ordersSkipped,
          expensesCreated,
          expensesSkipped,
        };
      },
      { timeout: 60000 }
    );

    return NextResponse.json({ ok: true, summary, result });
  } catch (error: any) {
    console.error('Bulk opening data import error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to import opening data' },
      { status: 500 }
    );
  }
}
