import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

interface RouteParams {
    params: Promise<{ shopName: string }>;
}

function getStorefrontShopWhere(shopName: string) {
    return {
        OR: [
            { name: { equals: shopName, mode: 'insensitive' as const } },
            { name: { equals: shopName.replace(/-/g, ' '), mode: 'insensitive' as const } }
        ]
    };
}

export async function GET(_: Request, { params }: RouteParams) {
    try {
        const { shopName } = await params;

        const shop = await prisma.shop.findFirst({
            where: getStorefrontShopWhere(shopName),
            select: {
                id: true,
                name: true,
                address: true,
                heroTitle: true,
                heroSubtitle: true,
                primaryColor: true,
                isStorefrontEnabled: true,
                transferBankName: true,
                transferAccountName: true,
                transferAccountNumber: true,
            }
        });

        if (!shop) {
            return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
        }

        const supportsBankTransfer = Boolean(
            shop.transferBankName &&
            shop.transferAccountName &&
            shop.transferAccountNumber
        );

        const inStockProductsWhere = {
            shopId: shop.id,
            stock: { gt: 0 },
        };

        // These selections intentionally omit internal product information
        // (cost, supplier, barcode, and branch data) while including every
        // field the public storefront needs to render and add an item to cart.
        const publicProductSelect = {
            id: true,
            name: true,
            price: true,
            stock: true,
            packSize: true,
            packName: true,
            packPrice: true,
            categoryName: true,
            isFeatured: true,
            createdAt: true,
            updatedAt: true,
        } as const;

        const [products, featuredProducts, categoryRows] = await Promise.all([
            prisma.product.findMany({
                where: inStockProductsWhere,
                select: publicProductSelect,
                orderBy: { createdAt: 'desc' },
            }),
            prisma.product.findMany({
                where: { ...inStockProductsWhere, isFeatured: true },
                select: publicProductSelect,
                orderBy: { updatedAt: 'desc' },
                take: 4,
            }),
            prisma.product.findMany({
                where: inStockProductsWhere,
                select: { categoryName: true },
                distinct: ['categoryName'],
            }),
        ]);

        const categories = categoryRows
            .map((product) => product.categoryName)
            .filter((category): category is string => Boolean(category));

        const serializeProduct = (product: (typeof products)[number]) => ({
            ...product,
            price: Number(product.price),
        });

        return NextResponse.json({
            ...shop,
            supportsBankTransfer,
            productCount: products.length,
            categories,
            products: products.map(serializeProduct),
            featuredProducts: featuredProducts.map(serializeProduct),
        });
    } catch (error) {
        console.error('Storefront shop lookup error:', error);
        return NextResponse.json({ error: 'Failed to load storefront shop' }, { status: 500 });
    }
}
