import { prisma } from '@/lib/prisma';
import ProductCard from '../_components/ProductCard';
import ShopFilters, { DesktopCategorySidebar } from '../_components/ShopFilters';
import { notFound } from 'next/navigation';
import { Search, ShoppingBag, Filter, X, Star, Store, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

interface PageProps {
    params: Promise<{ shopName: string }>;
    searchParams: Promise<{ category?: string; search?: string }>;
}

export default async function ShopPage({ params, searchParams }: PageProps) {
    const { shopName } = await params;
    const { category, search } = await searchParams;

    const shop = await prisma.shop.findFirst({
        where: {
            OR: [
                { name: { equals: shopName, mode: 'insensitive' } },
                { name: { equals: shopName.replace(/-/g, ' '), mode: 'insensitive' } }
            ]
        },
        select: {
            id: true,
            name: true,
            address: true,
            heroTitle: true,
            heroSubtitle: true,
            primaryColor: true
        }
    });

    if (!shop) return notFound();

    // Stats
    const allProductsCount = await prisma.product.count({
        where: { shopId: shop.id, stock: { gt: 0 } }
    });

    // Categories
    const categories = await prisma.product.findMany({
        where: { shopId: shop.id, stock: { gt: 0 } },
        select: { categoryName: true },
        distinct: ['categoryName']
    });

    const uniqueCategories = categories
        .map(c => c.categoryName)
        .filter((c): c is string => c !== null);

    // Products query
    const whereClause: any = {
        shopId: shop.id,
        stock: { gt: 0 },
    };

    if (category && category !== 'all') {
        whereClause.categoryName = category;
    }

    if (search) {
        whereClause.name = { contains: search, mode: 'insensitive' };
    }

    const products = await prisma.product.findMany({
        where: whereClause,
        orderBy: { createdAt: 'desc' }
    });

    // Featured Products
    const featuredProducts = await prisma.product.findMany({
        where: {
            shopId: shop.id,
            stock: { gt: 0 },
            isFeatured: true
        },
        orderBy: { updatedAt: 'desc' },
        take: 4
    });

    const primaryColor = shop.primaryColor || 'blue';
    const accentColorMap: Record<string, string> = {
        blue: 'text-blue-600 dark:text-blue-400',
        purple: 'text-purple-600 dark:text-purple-400',
        emerald: 'text-emerald-600 dark:text-emerald-400',
        orange: 'text-orange-600 dark:text-orange-400',
        pink: 'text-pink-600 dark:text-pink-400',
        neutral: 'text-gray-700 dark:text-gray-300',
    };
    const accentText = accentColorMap[primaryColor] || accentColorMap.blue;

    return (
        <div className="space-y-8 pb-12">
            {/* Shop Header */}
            <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-800 sm:p-6">
                <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                    <div className="flex min-w-0 gap-4">
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-gray-900 text-white shadow-sm dark:bg-white dark:text-gray-900">
                            <Store className="h-7 w-7" />
                        </div>
                        <div className="min-w-0">
                            <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-3xl">
                                {shop.heroTitle || shop.name}
                            </h1>
                            <p className="mt-1 max-w-2xl text-sm text-gray-600 dark:text-gray-300 sm:text-base">
                                {shop.heroSubtitle || `Shop available products from ${shop.name}.`}
                            </p>
                            {shop.address && (
                                <p className="mt-2 flex items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400">
                                    <MapPin className="h-4 w-4 shrink-0" />
                                    <span className="truncate">{shop.address}</span>
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                        <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700 dark:border-gray-700 dark:bg-gray-900/60 dark:text-gray-300">
                            <ShoppingBag className={`h-4 w-4 ${accentText}`} />
                            <span><strong className="text-gray-900 dark:text-white">{allProductsCount}</strong> products</span>
                        </div>
                        {category && category !== 'all' && (
                            <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700 dark:border-gray-700 dark:bg-gray-900/60 dark:text-gray-300">
                                <Filter className={`h-4 w-4 ${accentText}`} />
                                <span className="truncate">{category}</span>
                            </div>
                        )}
                    </div>
                </div>

                <div className="mt-5">
                    <ShopFilters categories={uniqueCategories} activeCategory={category} />
                </div>
            </section>

            {/* Featured Section */}
            {featuredProducts.length > 0 && (
                <section className="space-y-6">
                    <div className="flex items-center gap-2">
                        <Star className={`w-6 h-6 ${accentText}`} />
                        <h2 className="text-2xl font-bold tracking-tight">Featured Collection</h2>
                    </div>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                        {featuredProducts.map((product) => (
                            <ProductCard
                                key={product.id}
                                product={{
                                    id: product.id,
                                    name: product.name,
                                    price: Number(product.price),
                                    categoryName: product.categoryName,
                                    stock: Number(product.stock),
                                    unitLabel: product.unitLabel || 'pcs',
                                    allowDecimalQty: Boolean(product.allowDecimalQty),
                                    packSize: product.packSize,
                                    packName: product.packName,
                                    packPrice: product.packPrice == null ? null : Number(product.packPrice),
                                }}
                            />
                        ))}
                    </div>
                </section>
            )}

            <div className="flex flex-col md:flex-row gap-8">
                {/* Desktop Sidebar */}
                <DesktopCategorySidebar categories={uniqueCategories} activeCategory={category} />

                {/* Main Content */}
                <div className="flex-1">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                            {search ? `Results for "${search}"` : (category || 'All Products')}
                        </h2>
                        <span className="text-sm text-gray-500 dark:text-gray-400">
                            {products.length} found
                        </span>
                    </div>

                    {products.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-20 bg-gray-50 dark:bg-gray-800/50 rounded-3xl border border-dashed border-gray-200 dark:border-gray-700">
                            <div className="w-20 h-20 bg-white dark:bg-gray-800 rounded-2xl shadow-sm flex items-center justify-center mb-6 ring-1 ring-gray-100 dark:ring-gray-700">
                                <Search className="w-10 h-10 text-gray-400 opacity-50" />
                            </div>
                            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                                No products found
                            </h3>
                            <p className="text-gray-500 dark:text-gray-400 text-center max-w-sm mb-6">
                                Try adjusting your search or filters.
                            </p>
                            {(search || category) && (
                                <Button asChild variant="outline">
                                    <Link href={`/shop/${shopName}`} className="gap-2">
                                        <X className="w-4 h-4" />
                                        Clear Filters
                                    </Link>
                                </Button>
                            )}
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
                            {products.map((product) => (
                                <ProductCard
                                    key={product.id}
                                    product={{
                                        id: product.id,
                                        name: product.name,
                                        price: Number(product.price),
                                        categoryName: product.categoryName,
                                        stock: Number(product.stock),
                                        unitLabel: product.unitLabel || 'pcs',
                                        allowDecimalQty: Boolean(product.allowDecimalQty),
                                        packSize: product.packSize,
                                        packName: product.packName,
                                        packPrice: product.packPrice == null ? null : Number(product.packPrice),
                                    }}
                                />
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
