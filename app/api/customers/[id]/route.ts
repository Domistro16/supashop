import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await verifyAuth(request);
    if (!authResult.user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const shopId = getShopId(request);
    if (!shopId) {
      return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    }

    const { id } = await params;

    const customer = await prisma.customer.findUnique({
      where: { id },
      include: {
        loyaltyPoint: true,
        _count: { select: { sales: true } },
        sales: {
          orderBy: { createdAt: 'desc' },
          take: 200,
          include: {
            installments: {
              orderBy: { createdAt: 'asc' },
              select: {
                id: true,
                amount: true,
                paymentMethod: true,
                bankName: true,
                bankReference: true,
                notes: true,
                createdAt: true,
              },
            },
            saleItems: {
              include: {
                product: {
                  select: {
                    id: true,
                    name: true,
                    price: true,
                    stock: true,
                    unitLabel: true,
                    categoryName: true,
                    supplierId: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!customer || customer.shopId !== shopId) {
      return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
    }

    const now = new Date();
    const aging = { current: 0, days1to30: 0, days31to60: 0, days60plus: 0 };
    let totalBilled = 0;
    let totalPaid = 0;
    let outstandingBalance = 0;
    let unpaidOrdersCount = 0;
    let totalWeightKg = 0;

    const productAgg = new Map<
      string,
      {
        productId: string;
        name: string;
        category: string;
        unitLabel: string;
        totalQty: number;
        totalSpent: number;
        ordersCount: number;
      }
    >();

    type StatementEvent = {
      id: string;
      date: string;
      orderId: string;
      saleId: string;
      type: 'invoice' | 'payment';
      description: string;
      method: string | null;
      debit: number;
      credit: number;
    };
    const events: StatementEvent[] = [];

    const serializedSales = customer.sales.map((sale) => {
      const total = Number(sale.totalAmount);
      const paid = Number(sale.amountPaid);
      const balance = Number(sale.outstandingBalance);

      totalBilled += total;
      totalPaid += paid;
      outstandingBalance += balance;

      if (balance > 0.01) {
        unpaidOrdersCount += 1;
        const overdueDays = sale.creditDueDate
          ? Math.floor((now.getTime() - sale.creditDueDate.getTime()) / 86_400_000)
          : Math.floor((now.getTime() - sale.createdAt.getTime()) / 86_400_000);
        if (overdueDays <= 0) aging.current += balance;
        else if (overdueDays <= 30) aging.days1to30 += balance;
        else if (overdueDays <= 60) aging.days31to60 += balance;
        else aging.days60plus += balance;
      }

      const itemSummaries: string[] = [];
      const seenProductInOrder = new Set<string>();

      const items = sale.saleItems.map((item) => {
        const qty = Number(item.quantity);
        const unitPrice = Number(item.price);
        const lineTotal = Math.round(qty * unitPrice * 100) / 100;
        const unitLabel = item.product?.unitLabel || 'pcs';
        const prodName = item.product?.name || 'Item';

        if (unitLabel.toLowerCase() === 'kg') {
          totalWeightKg = Math.round((totalWeightKg + qty) * 1000) / 1000;
        }

        const qtyStr = Number.isInteger(qty) ? String(qty) : qty.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
        itemSummaries.push(`${prodName} (${qtyStr} ${unitLabel})`);

        const existingProd = productAgg.get(item.productId);
        if (existingProd) {
          existingProd.totalQty = Math.round((existingProd.totalQty + qty) * 1000) / 1000;
          existingProd.totalSpent = Math.round((existingProd.totalSpent + lineTotal) * 100) / 100;
          if (!seenProductInOrder.has(item.productId)) {
            existingProd.ordersCount += 1;
            seenProductInOrder.add(item.productId);
          }
        } else {
          productAgg.set(item.productId, {
            productId: item.productId,
            name: prodName,
            category: item.product?.categoryName || 'General',
            unitLabel,
            totalQty: qty,
            totalSpent: lineTotal,
            ordersCount: 1,
          });
          seenProductInOrder.add(item.productId);
        }

        return {
          id: item.id,
          productId: item.productId,
          productName: prodName,
          unitLabel,
          quantity: qty,
          price: unitPrice,
          lineTotal,
        };
      });

      const invoiceDesc =
        itemSummaries.length > 0
          ? `Order #${sale.orderId} — ${itemSummaries.slice(0, 3).join(', ')}${itemSummaries.length > 3 ? ` +${itemSummaries.length - 3} more` : ''}`
          : sale.customerNote || `Invoice #${sale.orderId}`;

      events.push({
        id: `inv-${sale.id}`,
        date: sale.createdAt.toISOString(),
        orderId: sale.orderId,
        saleId: sale.id,
        type: 'invoice',
        description: invoiceDesc,
        method: sale.paymentMethod || null,
        debit: total,
        credit: 0,
      });

      if (sale.installments.length > 0) {
        for (const inst of sale.installments) {
          events.push({
            id: `pay-${inst.id}`,
            date: inst.createdAt.toISOString(),
            orderId: sale.orderId,
            saleId: sale.id,
            type: 'payment',
            description: inst.notes
              ? `Payment (#${sale.orderId}) — ${inst.notes}`
              : `Payment received (#${sale.orderId})`,
            method: inst.paymentMethod || sale.paymentMethod || 'bank_transfer',
            debit: 0,
            credit: Number(inst.amount),
          });
        }
      } else if (paid > 0) {
        events.push({
          id: `pay-sale-${sale.id}`,
          date: sale.createdAt.toISOString(),
          orderId: sale.orderId,
          saleId: sale.id,
          type: 'payment',
          description: `Payment received (#${sale.orderId})`,
          method: sale.paymentMethod || 'cash',
          debit: 0,
          credit: paid,
        });
      }

      return {
        id: sale.id,
        orderId: sale.orderId,
        totalAmount: total,
        amountPaid: paid,
        outstandingBalance: balance,
        paymentStatus: sale.paymentStatus,
        paymentMethod: sale.paymentMethod,
        paymentType: sale.paymentType,
        creditDueDate: sale.creditDueDate ? sale.creditDueDate.toISOString() : null,
        customerNote: sale.customerNote,
        createdAt: sale.createdAt.toISOString(),
        items,
        installments: sale.installments.map((inst) => ({
          id: inst.id,
          amount: Number(inst.amount),
          paymentMethod: inst.paymentMethod,
          bankName: inst.bankName,
          bankReference: inst.bankReference,
          notes: inst.notes,
          createdAt: inst.createdAt.toISOString(),
        })),
      };
    });

    // Build chronological running balance statement (oldest -> newest)
    events.sort((a, b) => {
      const diff = new Date(a.date).getTime() - new Date(b.date).getTime();
      if (diff !== 0) return diff;
      // Put invoice before payment when timestamp matches
      if (a.type !== b.type) return a.type === 'invoice' ? -1 : 1;
      return 0;
    });

    let runningBalance = 0;
    const statementRows = events.map((ev) => {
      runningBalance = Math.round((runningBalance + ev.debit - ev.credit) * 100) / 100;
      return { ...ev, runningBalance };
    });

    const topProducts = [...productAgg.values()].sort((a, b) => b.totalSpent - a.totalSpent);
    const creditLimit = Number(customer.creditLimit || 0);

    return NextResponse.json({
      customer: {
        ...customer,
        totalSpent: Number(customer.totalSpent),
        creditLimit,
        outstandingBalance: Math.round(outstandingBalance * 100) / 100,
        sales: serializedSales,
      },
      portfolio: {
        totalBilled: Math.round(totalBilled * 100) / 100,
        totalPaid: Math.round(totalPaid * 100) / 100,
        outstandingBalance: Math.round(outstandingBalance * 100) / 100,
        unpaidOrdersCount,
        totalOrdersCount: customer._count.sales,
        totalWeightKg,
        creditApproved: customer.creditApproved,
        creditLimit,
        creditDueDays: customer.creditDueDays,
        creditAvailable: creditLimit > 0 ? Math.max(0, Math.round((creditLimit - outstandingBalance) * 100) / 100) : 0,
        aging,
        topProducts,
        statementRows,
      },
    });
  } catch (error) {
    console.error('Get customer error:', error);
    return NextResponse.json({ error: 'Failed to fetch customer' }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await verifyAuth(request);
    if (!authResult.user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const shopId = getShopId(request);
    if (!shopId) {
      return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    }

    const { id } = await params;
    const body = await request.json();
    const { name, email, phone, address, notes, tags, creditApproved, creditLimit, creditDueDays, priceListId } = body;

    const existing = await prisma.customer.findUnique({
      where: { id },
    });

    if (!existing || existing.shopId !== shopId) {
      return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
    }
    if (priceListId) {
      const priceList = await prisma.priceList.findFirst({ where: { id: priceListId, shopId }, select: { id: true } });
      if (!priceList) return NextResponse.json({ error: 'Price list not found' }, { status: 404 });
    }

    // Check for duplicate phone or email (excluding current customer)
    if (phone || email) {
      const duplicate = await prisma.customer.findFirst({
        where: {
          shopId,
          id: { not: id },
          OR: [
            ...(phone ? [{ phone }] : []),
            ...(email ? [{ email }] : []),
          ],
        },
      });

      if (duplicate) {
        return NextResponse.json({
          error: 'Another customer with this phone or email already exists',
        }, { status: 400 });
      }
    }

    const customer = await prisma.customer.update({
      where: { id },
      data: {
        name,
        email,
        phone,
        address,
        notes,
        tags,
        ...(creditApproved !== undefined ? { creditApproved: Boolean(creditApproved) } : {}),
        ...(creditLimit !== undefined ? { creditLimit: Math.max(0, Number(creditLimit) || 0) } : {}),
        ...(creditDueDays !== undefined ? { creditDueDays: Math.max(1, Math.floor(Number(creditDueDays) || 7)) } : {}),
        ...(priceListId !== undefined ? { priceListId: priceListId || null } : {}),
      },
      include: {
        loyaltyPoint: true,
      },
    });

    return NextResponse.json({ customer });
  } catch (error) {
    console.error('Update customer error:', error);
    return NextResponse.json({ error: 'Failed to update customer' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await verifyAuth(request);
    if (!authResult.user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const shopId = getShopId(request);
    if (!shopId) {
      return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    }

    const { id } = await params;

    const customer = await prisma.customer.findUnique({
      where: { id },
    });

    if (!customer || customer.shopId !== shopId) {
      return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
    }

    await prisma.customer.delete({
      where: { id },
    });

    return NextResponse.json({ message: 'Customer deleted successfully' });
  } catch (error) {
    console.error('Delete customer error:', error);
    return NextResponse.json({ error: 'Failed to delete customer' }, { status: 500 });
  }
}
