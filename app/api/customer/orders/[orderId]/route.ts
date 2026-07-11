import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import jwt from 'jsonwebtoken';

interface RouteParams {
    params: Promise<{ orderId: string }>;
}

function getCustomerId(request: NextRequest): string | null {
    const authHeader = request.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
        return null;
    }

    const token = authHeader.substring('Bearer '.length).trim();
    if (!token) {
        return null;
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'customer-secret-key');
        if (typeof decoded === 'string' || typeof decoded.customerId !== 'string') {
            return null;
        }

        return decoded.customerId;
    } catch {
        return null;
    }
}

/**
 * Returns a customer's own online order. The customer id from the signed token
 * is part of the query itself so another customer's order cannot be retrieved
 * by guessing either its UUID or public order reference.
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
    try {
        const customerId = getCustomerId(request);
        if (!customerId) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const customer = await prisma.customer.findUnique({
            where: { id: customerId },
            select: { shopId: true },
        });

        if (!customer) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { orderId } = await params;
        const sale = await prisma.sale.findFirst({
            where: {
                customerId,
                shopId: customer.shopId,
                isOnlineOrder: true,
                OR: [
                    { id: orderId },
                    { orderId },
                ],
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
                shop: {
                    select: {
                        id: true,
                        name: true,
                        address: true,
                        transferBankName: true,
                        transferAccountName: true,
                        transferAccountNumber: true,
                    },
                },
                saleItems: {
                    select: {
                        id: true,
                        saleId: true,
                        productId: true,
                        quantity: true,
                        price: true,
                        product: {
                            select: {
                                id: true,
                                name: true,
                            },
                        },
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

        if (!sale) {
            return NextResponse.json({ error: 'Order not found' }, { status: 404 });
        }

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
                shop: sale.shop,
                saleItems: sale.saleItems.map((item) => ({
                    id: item.id,
                    saleId: item.saleId,
                    productId: item.productId,
                    quantity: item.quantity,
                    price: Number(item.price),
                    product: item.product,
                })),
                installments: sale.installments.map((installment) => ({
                    ...installment,
                    amount: Number(installment.amount),
                    createdAt: installment.createdAt.toISOString(),
                })),
            },
        });
    } catch (error) {
        console.error('Customer order detail error:', error);
        return NextResponse.json({ error: 'Failed to get order' }, { status: 500 });
    }
}
