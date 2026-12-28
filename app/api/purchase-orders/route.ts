import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';
import { recordStockMovement } from '@server/services/inventoryLedger.service';

function generatePONumber(): string {
  const now = new Date();
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `PUR-${ymd}-${random}`;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function computeDueMeta(dueDate: Date | null, balanceOwed: number) {
  if (balanceOwed <= 0.01) {
    return { paymentStatus: 'paid' as const, dueStatus: 'paid' as const, daysDelta: null as number | null };
  }
  if (!dueDate) {
    return { paymentStatus: 'unpaid' as const, dueStatus: 'no_date' as const, daysDelta: null as number | null };
  }
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dueStart = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate()).getTime();
  const daysDelta = Math.round((dueStart - startToday) / 86_400_000);
  const dueStatus =
    daysDelta < 0
      ? ('overdue' as const)
      : daysDelta === 0
        ? ('due_today' as const)
        : daysDelta <= 7
          ? ('due_soon' as const)
          : ('upcoming' as const);
  return { paymentStatus: 'unpaid' as const, dueStatus, daysDelta };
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

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') || undefined;
    const supplierId = searchParams.get('supplierId') || undefined;

    const where: any = { shopId };
    if (status) where.status = status;
    if (supplierId) where.supplierId = supplierId;

    const rawOrders = await prisma.purchaseOrder.findMany({
      where,
      include: {
        supplier: {
          select: { id: true, name: true, email: true, phone: true },
        },
        items: {
          include: {
            product: {
              select: { id: true, name: true, unitLabel: true, price: true, stock: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    let totalPurchases = 0;
    let totalPaid = 0;
    let totalUnpaid = 0;
    let unpaidCount = 0;
    let overdueCount = 0;

    const purchaseOrders = rawOrders.map((po) => {
      const total = round2(Number(po.totalAmount) + Number(po.transportCost || 0));
      const paid = round2(Number(po.amountPaid || 0));
      const isCancelled = po.status === 'cancelled';
      const balanceOwed = isCancelled ? 0 : round2(Math.max(0, total - paid));
      const meta = computeDueMeta(po.dueDate, balanceOwed);
      const paymentStatus = isCancelled
        ? 'cancelled'
        : balanceOwed <= 0.01
          ? 'paid'
          : paid > 0
            ? 'partial'
            : 'unpaid';

      if (!isCancelled) {
        totalPurchases = round2(totalPurchases + total);
        totalPaid = round2(totalPaid + Math.min(total, paid));
        totalUnpaid = round2(totalUnpaid + balanceOwed);
        if (balanceOwed > 0.01) {
          unpaidCount += 1;
          if (meta.dueStatus === 'overdue' || meta.dueStatus === 'due_today') {
            overdueCount += 1;
          }
        }
      }

      return {
        ...po,
        totalAmount: Number(po.totalAmount),
        transportCost: Number(po.transportCost || 0),
        grandTotal: total,
        amountPaid: paid,
        balanceOwed,
        paymentStatus,
        dueStatus: isCancelled ? 'paid' : meta.dueStatus,
        daysDelta: isCancelled ? null : meta.daysDelta,
        items: po.items.map((item) => ({
          ...item,
          quantityOrdered: Number(item.quantityOrdered),
          quantityReceived: Number(item.quantityReceived),
          unitCost: Number(item.unitCost),
          product: item.product
            ? {
                ...item.product,
                price: Number(item.product.price),
                stock: Number(item.product.stock),
              }
            : null,
        })),
      };
    });

    return NextResponse.json({
      purchaseOrders,
      summary: {
        totalPurchases,
        totalPaid,
        totalUnpaid,
        unpaidCount,
        overdueCount,
      },
    });
  } catch (error) {
    console.error('Get purchase orders error:', error);
    return NextResponse.json({ error: 'Failed to fetch purchase orders' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await verifyAuth(request);
    if (!authResult.user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const shopId = getShopId(request);
    if (!shopId) {
      return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    }

    const body = await request.json();
    const {
      supplierId,
      newSupplierName,
      newSupplierPhone,
      items,
      notes,
      supplierInvoiceNumber,
      expectedAt,
      transportCost = 0,
      amountPaid = 0,
      dueDate,
      receiveImmediately = false,
      paymentStatus: requestedPaymentStatus,
    } = body;

    if (!supplierId && !newSupplierName?.trim()) {
      return NextResponse.json(
        { error: 'Choose a supplier or enter a new supplier name' },
        { status: 400 }
      );
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'Add at least one meat part / product to this purchase' }, { status: 400 });
    }

    const parsedTransport = round2(Math.max(0, Number(transportCost) || 0));
    const parsedDueDate = dueDate ? new Date(dueDate) : null;
    if (parsedDueDate && Number.isNaN(parsedDueDate.getTime())) {
      return NextResponse.json({ error: 'Enter a valid payment due date' }, { status: 400 });
    }

    const createdPO = await prisma.$transaction(
      async (tx) => {
        // Resolve or create supplier inline
        let resolvedSupplierId = supplierId as string | undefined;
        if (resolvedSupplierId) {
          const existingSupplier = await tx.supplier.findFirst({
            where: { id: resolvedSupplierId, shopId },
          });
          if (!existingSupplier) {
            throw new Error('Selected supplier not found');
          }
        } else {
          const supName = String(newSupplierName).trim();
          const existingByName = await tx.supplier.findFirst({
            where: { shopId, name: { equals: supName, mode: 'insensitive' } },
          });
          if (existingByName) {
            resolvedSupplierId = existingByName.id;
          } else {
            const createdSupplier = await tx.supplier.create({
              data: {
                shopId,
                name: supName,
                phone: typeof newSupplierPhone === 'string' && newSupplierPhone.trim() ? newSupplierPhone.trim() : null,
              },
            });
            resolvedSupplierId = createdSupplier.id;
          }
        }

        let itemsTotal = 0;
        const resolvedItems: Array<{
          productId: string;
          productName: string;
          quantityOrdered: number;
          unitCost: number;
          sellingPrice?: number;
        }> = [];

        for (const item of items) {
          const qty = round3(Number(item.quantityOrdered ?? item.quantity));
          if (!Number.isFinite(qty) || qty <= 0) {
            throw new Error('Each item must have a positive quantity (e.g. 25 or 12.5 kg)');
          }

          let resolvedProductId = item.productId as string | undefined;
          let productName = '';
          let defaultCost = 0;

          if (resolvedProductId) {
            const product = await tx.product.findFirst({
              where: { id: resolvedProductId, shopId },
              select: { id: true, name: true, costPrice: true, price: true },
            });
            if (!product) throw new Error(`Product ${resolvedProductId} not found`);
            productName = product.name;
            defaultCost = Number(product.costPrice ?? 0);
          } else if (item.newProduct?.name?.trim()) {
            const np = item.newProduct;
            const unitLabel = (np.unitLabel || 'kg').trim().slice(0, 24) || 'kg';
            const sellingPrice = round2(Number(np.sellingPrice ?? np.price ?? item.unitCost ?? 0));
            const cost = round2(Number(item.unitCost ?? 0));
            if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) {
              throw new Error(`Enter a selling price for new product "${np.name}"`);
            }
            const createdProd = await tx.product.create({
              data: {
                shopId,
                name: np.name.trim(),
                categoryName: np.categoryName?.trim() || 'Meat',
                price: sellingPrice,
                costPrice: cost > 0 ? cost : null,
                stock: 0,
                unitLabel,
                allowDecimalQty: ['kg', 'g', 'l', 'ltr', 'lb', 'ton'].includes(unitLabel.toLowerCase()),
                supplierId: resolvedSupplierId,
              },
            });
            resolvedProductId = createdProd.id;
            productName = createdProd.name;
            defaultCost = cost;
          } else {
            throw new Error('Select an existing product or enter a new product name');
          }

          const unitCost = round2(item.unitCost !== undefined && item.unitCost !== '' ? Number(item.unitCost) : defaultCost);
          if (!Number.isFinite(unitCost) || unitCost <= 0) {
            throw new Error(`Enter a buying cost per unit for "${productName}"`);
          }

          const sellingPrice =
            item.sellingPrice !== undefined && item.sellingPrice !== '' && Number(item.sellingPrice) > 0
              ? round2(Number(item.sellingPrice))
              : undefined;

          itemsTotal = round2(itemsTotal + qty * unitCost);
          resolvedItems.push({
            productId: resolvedProductId!,
            productName,
            quantityOrdered: qty,
            unitCost,
            sellingPrice,
          });
        }

        const grandTotal = round2(itemsTotal + parsedTransport);
        let effectivePaid = round2(Math.max(0, Number(amountPaid) || 0));
        if (requestedPaymentStatus === 'paid') {
          effectivePaid = grandTotal;
        } else if (requestedPaymentStatus === 'unpaid') {
          effectivePaid = 0;
        }
        effectivePaid = Math.min(grandTotal, effectivePaid);

        const now = new Date();
        const po = await tx.purchaseOrder.create({
          data: {
            poNumber: generatePONumber(),
            shopId,
            supplierId: resolvedSupplierId!,
            totalAmount: itemsTotal,
            transportCost: parsedTransport,
            amountPaid: effectivePaid,
            dueDate: effectivePaid < grandTotal ? parsedDueDate : null,
            notes: typeof notes === 'string' && notes.trim() ? notes.trim().slice(0, 1000) : null,
            supplierInvoiceNumber:
              typeof supplierInvoiceNumber === 'string' && supplierInvoiceNumber.trim()
                ? supplierInvoiceNumber.trim().slice(0, 120)
                : null,
            expectedAt: expectedAt ? new Date(expectedAt) : null,
            status: receiveImmediately ? 'received' : 'draft',
            sentAt: receiveImmediately ? now : null,
            receivedAt: receiveImmediately ? now : null,
          },
        });

        for (const item of resolvedItems) {
          await tx.purchaseOrderItem.create({
            data: {
              purchaseOrderId: po.id,
              productId: item.productId,
              quantityOrdered: item.quantityOrdered,
              quantityReceived: receiveImmediately ? item.quantityOrdered : 0,
              unitCost: item.unitCost,
            },
          });

          if (receiveImmediately) {
            const currentProduct = await tx.product.findUnique({
              where: { id: item.productId },
              select: { stock: true, costPrice: true },
            });
            const currentStock = Number(currentProduct?.stock || 0);
            const currentCost = Number(currentProduct?.costPrice || 0);
            const newTotalStock = currentStock + item.quantityOrdered;
            const newWeightedCost =
              newTotalStock > 0
                ? round2((currentStock * currentCost + item.quantityOrdered * item.unitCost) / newTotalStock)
                : item.unitCost;

            await tx.product.update({
              where: { id: item.productId },
              data: {
                stock: { increment: item.quantityOrdered },
                costPrice: newWeightedCost,
                supplierId: resolvedSupplierId,
                ...(item.sellingPrice ? { price: item.sellingPrice } : {}),
              },
            });

            await recordStockMovement(tx, {
              shopId,
              productId: item.productId,
              quantityDelta: item.quantityOrdered,
              movementType: 'purchase_receipt',
              referenceType: 'purchase_order',
              referenceId: po.id,
              notes: `Stock purchase ${po.poNumber}`,
              createdById: authResult.user!.id,
            });
          }
        }

        if (receiveImmediately) {
          await tx.supplier.update({
            where: { id: resolvedSupplierId! },
            data: {
              totalOrders: { increment: 1 },
              totalSpent: { increment: grandTotal },
              lastOrder: now,
            },
          });
        }

        await tx.activityLog.create({
          data: {
            shopId,
            staffId: authResult.user!.id,
            action: receiveImmediately ? 'record_stock_purchase' : 'create_purchase_order',
            details: {
              poNumber: po.poNumber,
              totalAmount: grandTotal,
              amountPaid: effectivePaid,
              balanceOwed: round2(grandTotal - effectivePaid),
              dueDate: parsedDueDate?.toISOString() || null,
              itemCount: resolvedItems.length,
            },
          },
        });

        return po;
      },
      { timeout: 30000 }
    );

    const completePO = await prisma.purchaseOrder.findUnique({
      where: { id: createdPO.id },
      include: {
        supplier: { select: { id: true, name: true, email: true, phone: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, unitLabel: true, stock: true, price: true } },
          },
        },
      },
    });

    return NextResponse.json({ purchaseOrder: completePO }, { status: 201 });
  } catch (error: any) {
    console.error('Create purchase order error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to record stock purchase' },
      { status: 400 }
    );
  }
}
