import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { assertStockAvailable, createStockReservation } from '@server/services/inventoryLedger.service';
import { priceSaleLines } from '@server/services/pricing.service';

function getStorefrontShopWhere(shopName: string) {
    return {
        OR: [
            { name: { equals: shopName, mode: 'insensitive' as const } },
            { name: { equals: shopName.replace(/-/g, ' '), mode: 'insensitive' as const } }
        ]
    };
}

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const { shopName, items, customer, note } = body;

        if (!shopName || !Array.isArray(items) || items.length === 0) {
            return NextResponse.json({ error: 'Shop and at least one item are required' }, { status: 400 });
        }

        // 1. Get Shop
        const shop = await prisma.shop.findFirst({
            where: getStorefrontShopWhere(shopName),
            include: { owner: true }
        });

        if (!shop) {
            return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
        }

        // 2. Get or create the customer before price-list resolution.
        // If customerId is provided (authenticated user), use it directly
        // Otherwise, try to find/create from guest info
        let customerId = body.customerId || null;

        if (!customerId && customer?.phone) {
            // Guest checkout - try to find existing customer by phone in this shop
            const existing = await prisma.customer.findFirst({
                where: { shopId: shop.id, phone: customer.phone }
            });

            if (existing) {
                customerId = existing.id;
            } else {
                const newCustomer = await prisma.customer.create({
                    data: {
                        shopId: shop.id,
                        name: customer.name,
                        phone: customer.phone,
                        email: customer.email,
                        address: "Online Order"
                    }
                });
                customerId = newCustomer.id;
            }
        }

        const pricedLines = await priceSaleLines(prisma, shop.id, customerId, items);
        const merchandiseTotal = Math.round(pricedLines.reduce((sum, line) => sum + line.lineTotal, 0) * 100) / 100;
        try {
            await assertStockAvailable(prisma, shop.id, pricedLines.map((line) => ({ productId: line.productId, quantity: line.quantity })));
        } catch (error) {
            return NextResponse.json({ error: error instanceof Error ? error.message : 'Insufficient stock' }, { status: 409 });
        }

        // 3. Generate Order ID
        const orderId = `ORD-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`;

        // Extract payment info from request (if provided by customer)
        const paymentType = body.paymentType || 'full';
        const supportsBankTransfer = Boolean(
            shop.transferBankName &&
            shop.transferAccountName &&
            shop.transferAccountNumber
        );
        const paymentMethod = body.paymentMethod || (supportsBankTransfer ? 'bank_transfer' : 'cash');
        const initialPayment = body.amountPaid ? Number(body.amountPaid) : 0;
        const deliveryFee = Math.max(0, Number(body.deliveryFee || 0));
        const deliveryAddress = typeof body.deliveryAddress === 'string' ? body.deliveryAddress.trim().slice(0, 500) : null;
        const deliveryRecipient = typeof body.deliveryRecipient === 'string' ? body.deliveryRecipient.trim().slice(0, 160) : null;
        const totalAmount = Math.round((merchandiseTotal + deliveryFee) * 100) / 100;

        if (paymentType === 'installment' && paymentMethod !== 'bank_transfer') {
            return NextResponse.json(
                { error: 'Installment orders currently require bank transfer' },
                { status: 400 }
            );
        }

        if (paymentMethod === 'bank_transfer' && !supportsBankTransfer) {
            return NextResponse.json(
                { error: 'This shop has not configured bank transfer details yet' },
                { status: 400 }
            );
        }

        // Calculate outstanding balance based on payment type
        const amountPaid = paymentType === 'full' ? 0 : initialPayment;
        const outstandingBalance = Math.max(totalAmount - amountPaid, 0);
        const paymentStatus = outstandingBalance <= 0 ? 'completed' : 'pending';

        // 4. Create a time-limited stock reservation. It prevents two pending
        // online orders from selling the same carton while payment is reviewed.
        const sale = await prisma.$transaction(async (tx) => {
            await assertStockAvailable(tx, shop.id, pricedLines.map((line) => ({ productId: line.productId, quantity: line.quantity })));
            const created = await tx.sale.create({ data: {
                orderId,
                shopId: shop.id,
                staffId: shop.ownerId, // Assign to owner initially? Or need a generic 'system' user?
                // Existing schema requires `staffId` (User relation).
                // Assigning to Owner is safest fallback.
                customerId,
                totalAmount,
                amountPaid,
                outstandingBalance,
                paymentStatus,
                paymentType,
                paymentMethod,
                bankName: paymentMethod === 'bank_transfer' ? shop.transferBankName : null,
                accountNumber: paymentMethod === 'bank_transfer' ? shop.transferAccountNumber : null,

                // Online Specifics
                isOnlineOrder: true,
                orderStatus: 'payment_pending', // Waiting for receipt
                customerNote: note,
                deliveryFee,
                deliveryAddress,
                deliveryRecipient,

                saleItems: {
                    create: pricedLines.map((line) => ({
                        productId: line.productId, productUnitId: line.productUnitId, quantity: line.quantity,
                        unitMode: line.unitMode, packQuantity: line.packQuantity, packSize: line.packSize,
                        packName: line.packName, packPrice: line.packPrice, price: line.price,
                        costPrice: line.costPrice, discountPercent: line.discountPercent,
                    }))
                }
            } });
            await createStockReservation(tx, created.id, pricedLines.map((line) => ({ productId: line.productId, quantity: line.quantity })));
            return created;
        });

        // For installment orders with an initial payment, create an Installment record
        // so the customer can attach a proof image for that specific payment.
        if (paymentType === 'installment' && amountPaid > 0) {
            await prisma.installment.create({
                data: {
                    saleId: sale.id,
                    amount: amountPaid,
                    paymentMethod,
                }
            });
        }

        return NextResponse.json({ success: true, orderId: sale.id, paymentType }); // Return UUID for lookup
    } catch (error) {
        console.error('Online Order Error:', error);
        return NextResponse.json({ error: 'Failed to process order' }, { status: 500 });
    }
}
