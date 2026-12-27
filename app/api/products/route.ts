import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';

export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyAuth(request);
    if (!authResult.user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    let shopId = getShopId(request);

    // Fallback to query param if not in header (for internal/admin calls)
    if (!shopId) {
      const { searchParams } = new URL(request.url);
      shopId = searchParams.get('shopId');
    }

    if (!shopId) {
      return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    }

    const products = await prisma.product.findMany({
      where: { shopId },
      orderBy: { createdAt: 'desc' },
      include: { units: { include: { priceTiers: true } } },
    });

    return NextResponse.json(products);
  } catch (error) {
    console.error('Get products error:', error);
    return NextResponse.json({ error: 'Failed to fetch products' }, { status: 500 });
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
    const { name, stock, price, categoryName, supplierId, costPrice, barcode, packSize, packName, packPrice, unitLabel, allowDecimalQty, units = [] } = body;

    const normalizedName = typeof name === 'string' ? name.trim() : '';
    const normalizedUnitLabel = typeof unitLabel === 'string' && unitLabel.trim().length > 0
      ? unitLabel.trim().slice(0, 24)
      : 'pcs';
    const WEIGHT_UNITS = new Set(['kg', 'g', 'lb', 'lbs', 'litre', 'litres', 'l', 'ton', 'tons']);
    const normalizedAllowDecimal = allowDecimalQty !== undefined
      ? Boolean(allowDecimalQty)
      : WEIGHT_UNITS.has(normalizedUnitLabel.toLowerCase());
    const rawStock = Number(stock);
    const normalizedStock = Number.isFinite(rawStock) ? Math.round(rawStock * 1000) / 1000 : NaN;
    const normalizedPrice = Number(price);
    if (!normalizedName || stock === undefined || price === undefined) {
      return NextResponse.json(
        { error: 'Name, stock, and price are required' },
        { status: 400 }
      );
    }
    if (!Number.isFinite(normalizedStock) || normalizedStock < 0) {
      return NextResponse.json({ error: 'Stock must be zero or a positive quantity' }, { status: 400 });
    }
    if (!Number.isFinite(normalizedPrice) || normalizedPrice <= 0) {
      return NextResponse.json({ error: 'Selling price must be a positive amount' }, { status: 400 });
    }

    const normalizedBarcode = typeof barcode === 'string' && barcode.trim() ? barcode.trim() : null;
    const normalizedPackSize = Number.isFinite(Number(packSize)) && Number(packSize) >= 1
      ? Math.floor(Number(packSize))
      : 1;
    const normalizedPackName = typeof packName === 'string' && packName.trim().length > 0
      ? packName.trim().slice(0, 40)
      : null;
    const normalizedPackPrice = packPrice == null || packPrice === ''
      ? null
      : Number(packPrice);
    if (normalizedPackPrice != null && (!Number.isFinite(normalizedPackPrice) || normalizedPackPrice <= 0)) {
      return NextResponse.json({ error: 'Wholesale pack price must be a positive amount' }, { status: 400 });
    }
    if (normalizedPackPrice != null && normalizedPackSize <= 1) {
      return NextResponse.json({ error: 'Set units per pack before setting a wholesale pack price' }, { status: 400 });
    }

    if (normalizedBarcode) {
      const existing = await prisma.product.findFirst({
        where: { shopId, barcode: normalizedBarcode },
      });
      if (existing) {
        return NextResponse.json(
          { error: `Barcode already used by product "${existing.name}"` },
          { status: 409 }
        );
      }
    }

    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({ data: {
        shopId,
        name: normalizedName,
        stock: normalizedStock,
        unitLabel: normalizedUnitLabel,
        allowDecimalQty: normalizedAllowDecimal,
        price: normalizedPrice,
        categoryName,
        supplierId: supplierId || null,
        costPrice: costPrice || null,
        barcode: normalizedBarcode,
        packSize: normalizedPackSize,
        packName: normalizedPackName,
        packPrice: normalizedPackPrice,
      } });
      const requestedUnits = Array.isArray(units) ? units : [];
      const unitRows = [
        { name: normalizedUnitLabel, conversionFactor: 1, sellingPrice: normalizedPrice, purchaseCost: costPrice || null, isDefault: true },
        ...(normalizedPackSize > 1 ? [{ name: normalizedPackName || 'pack', conversionFactor: normalizedPackSize, sellingPrice: normalizedPackPrice ?? normalizedPrice * normalizedPackSize, purchaseCost: costPrice ? Number(costPrice) * normalizedPackSize : null, isDefault: false }] : []),
        ...requestedUnits,
      ];
      const seen = new Set<string>();
      for (const unit of unitRows) {
        const unitName = typeof unit.name === 'string' ? unit.name.trim().slice(0, 40) : '';
        const factor = Math.floor(Number(unit.conversionFactor));
        const sellingPrice = Number(unit.sellingPrice);
        if (!unitName || seen.has(unitName.toLowerCase()) || factor < 1 || sellingPrice <= 0) continue;
        seen.add(unitName.toLowerCase());
        await tx.productUnit.create({ data: { productId: created.id, name: unitName, conversionFactor: factor, sellingPrice, purchaseCost: unit.purchaseCost == null ? null : Number(unit.purchaseCost), sku: unit.sku || null, barcode: unit.barcode || null, minimumOrderQty: Math.max(1, Math.floor(Number(unit.minimumOrderQty) || 1)), orderMultiple: Math.max(1, Math.floor(Number(unit.orderMultiple) || 1)), isDefault: Boolean(unit.isDefault) } });
      }
      return created;
    });

    // Log activity
    await prisma.activityLog.create({
      data: {
        shopId,
        staffId: authResult.user.id,
        action: 'add_product',
        details: {
          productId: product.id,
          productName: product.name,
        },
      },
    });

    return NextResponse.json(product, { status: 201 });
  } catch (error) {
    console.error('Create product error:', error);
    return NextResponse.json({ error: 'Failed to create product' }, { status: 500 });
  }
}
