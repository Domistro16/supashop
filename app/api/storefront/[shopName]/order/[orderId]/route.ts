import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

interface RouteParams {
  params: Promise<{ shopName: string; orderId: string }>;
}

function getStorefrontShopWhere(shopName: string) {
  return {
    OR: [
      { name: { equals: shopName, mode: 'insensitive' as const } },
      { name: { equals: shopName.replace(/-/g, ' '), mode: 'insensitive' as const } },
    ],
  };
}

/**
 * Guest checkout on the existing web storefront exposes an order page by its
 * opaque UUID. This API is the native equivalent: it deliberately returns no
 * customer contact data and only exposes a sale belonging to the requested
 * public storefront.
 */
export async function GET(_: Request, { params }: RouteParams) {
  try {
    const { shopName, orderId } = await params;
    const shop = await prisma.shop.findFirst({
      where: getStorefrontShopWhere(shopName),
      select: { id: true, name: true, address: true, transferBankName: true, transferAccountName: true, transferAccountNumber: true },
    });

    if (!shop) return NextResponse.json({ error: 'Shop not found' }, { status: 404 });

    const sale = await prisma.sale.findFirst({
      where: {
        shopId: shop.id,
        isOnlineOrder: true,
        OR: [{ id: orderId }, { orderId }],
      },
      select: {
        id: true,
        orderId: true,
        totalAmount: true,
        amountPaid: true,
        outstandingBalance: true,
        paymentMethod: true,
        paymentStatus: true,
        paymentType: true,
        orderStatus: true,
        proofOfPayment: true,
        createdAt: true,
        saleItems: {
          select: {
            id: true,
            saleId: true,
            productId: true,
            quantity: true,
            price: true,
            product: { select: { id: true, name: true } },
          },
        },
        installments: {
          select: {
            id: true,
            saleId: true,
            amount: true,
            paymentMethod: true,
            proofOfPayment: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!sale) return NextResponse.json({ error: 'Order not found' }, { status: 404 });

    return NextResponse.json({
      order: {
        id: sale.id,
        orderId: sale.orderId,
        totalAmount: Number(sale.totalAmount),
        amountPaid: Number(sale.amountPaid),
        outstandingBalance: Number(sale.outstandingBalance),
        paymentMethod: sale.paymentMethod,
        paymentStatus: sale.paymentStatus,
        paymentType: sale.paymentType,
        orderStatus: sale.orderStatus,
        proofOfPayment: sale.proofOfPayment,
        createdAt: sale.createdAt.toISOString(),
        shop,
        saleItems: sale.saleItems.map((item) => ({ ...item, price: Number(item.price) })),
        installments: sale.installments.map((installment) => ({
          ...installment,
          amount: Number(installment.amount),
          createdAt: installment.createdAt.toISOString(),
        })),
      },
    });
  } catch (error) {
    console.error('Public storefront order detail error:', error);
    return NextResponse.json({ error: 'Failed to load order' }, { status: 500 });
  }
}
