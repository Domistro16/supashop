import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';
import { assertStockAvailable, recordStockMovement } from '@server/services/inventoryLedger.service';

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
        const {
            amountPaid,
            paymentMethod,
            notes,
            proofOfPayment,
        } = body;

        if (!amountPaid || amountPaid <= 0) {
            return NextResponse.json({ error: 'Valid amount is required' }, { status: 400 });
        }

        // Find sale
        const sale = await prisma.sale.findFirst({
            where: {
                shopId,
                OR: [
                    { id },
                    { orderId: id }
                ]
            },
            include: {
                installments: {
                    orderBy: { createdAt: 'desc' },
                },
                saleItems: true,
                stockReservation: { include: { items: true } },
            },
        });

        if (!sale) {
            return NextResponse.json({ error: 'Sale not found' }, { status: 404 });
        }

        if (sale.paymentStatus === 'completed') {
            return NextResponse.json({ error: 'Sale is already fully paid' }, { status: 400 });
        }

        const previousAmountPaid = Number(sale.amountPaid);
        const totalAmount = Number(sale.totalAmount);

        // Check overpayment
        if (previousAmountPaid + Number(amountPaid) > totalAmount) {
            return NextResponse.json({
                error: `Amount exceeds outstanding balance of ${(totalAmount - previousAmountPaid).toLocaleString()}`
            }, { status: 400 });
        }

        const newAmountPaid = previousAmountPaid + Number(amountPaid);
        const newOutstandingBalance = Math.max(0, totalAmount - newAmountPaid);
        const newPaymentStatus = newOutstandingBalance > 0 ? 'pending' : 'completed';
        const isStorefrontSale = sale.isOnlineOrder;
        const resolvedPaymentMethod = isStorefrontSale
            ? (sale.paymentMethod || paymentMethod || 'cash')
            : (paymentMethod || 'cash');
        const matchingInstallmentProof = sale.paymentType === 'installment'
            ? sale.installments.find((inst) =>
                Boolean(inst.proofOfPayment) && Number(inst.amount) === Number(amountPaid)
            )?.proofOfPayment
            : null;
        const storefrontProof = isStorefrontSale
            ? (
                sale.paymentType === 'installment'
                    ? (matchingInstallmentProof || sale.installments.find((inst) => Boolean(inst.proofOfPayment))?.proofOfPayment || sale.proofOfPayment || null)
                    : (sale.proofOfPayment || null)
            )
            : null;
        const resolvedProof = isStorefrontSale ? storefrontProof : (proofOfPayment || null);
        const resolvedNotes = typeof notes === 'string' && notes.trim().length > 0 ? notes.trim().slice(0, 500) : null;

        const shouldAdvanceOrderStatus = isStorefrontSale &&
            (sale.orderStatus === 'payment_review' || sale.orderStatus === 'payment_pending');
        const nextOrderStatus = shouldAdvanceOrderStatus
            ? (newPaymentStatus === 'completed' ? 'ready_for_collection' : 'payment_pending')
            : sale.orderStatus;

        const shouldDeductStock = isStorefrontSale && !sale.stockDeductedAt;

        const updatedSale = await prisma.$transaction(async (tx) => {
            // Create installment record
            await tx.installment.create({
                data: {
                    saleId: sale.id, // Use UUID from found sale
                    amount: amountPaid,
                    paymentMethod: resolvedPaymentMethod,
                    proofOfPayment: resolvedProof,
                    notes: resolvedNotes,
                },
            });

            if (shouldDeductStock) {
                await assertStockAvailable(tx, shopId, sale.saleItems.map((item) => ({ productId: item.productId, quantity: item.quantity })), sale.id);
                for (const item of sale.saleItems) {
                    await tx.product.update({
                        where: { id: item.productId },
                        data: { stock: { decrement: item.quantity } },
                    });
                    await recordStockMovement(tx, {
                        shopId, productId: item.productId, quantityDelta: -item.quantity,
                        movementType: 'sale', referenceType: 'sale', referenceId: sale.id,
                        createdById: authResult.user.id,
                    });
                }
                if (sale.stockReservation?.status === 'active') {
                    await tx.stockReservation.update({ where: { id: sale.stockReservation.id }, data: { status: 'completed' } });
                }
            }

            // Update sale totals
            return tx.sale.update({
                where: { id: sale.id },
                data: {
                    amountPaid: newAmountPaid,
                    outstandingBalance: newOutstandingBalance,
                    paymentStatus: newPaymentStatus,
                    orderStatus: nextOrderStatus,
                    ...(shouldDeductStock ? { stockDeductedAt: new Date() } : {}),
                },
                include: {
                    installments: {
                        orderBy: { createdAt: 'asc' },
                    },
                },
            });
        });

        // Log activity
        await prisma.activityLog.create({
            data: {
                shopId,
                staffId: authResult.user.id,
                action: 'add_installment',
                details: {
                    saleId: sale.id,
                    orderId: sale.orderId,
                    amountAdded: amountPaid.toString(),
                    paymentStatus: newPaymentStatus,
                },
            },
        });

        return NextResponse.json(updatedSale);
    } catch (error) {
        console.error('Update payment error:', error);
        return NextResponse.json({ error: 'Failed to update payment' }, { status: 500 });
    }
}
