import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';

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
    const search = searchParams.get('search') || undefined;
    const tag = searchParams.get('tag') || undefined;
    const sortBy = searchParams.get('sortBy') || 'createdAt';
    const sortOrder = searchParams.get('sortOrder') || 'desc';

    const where: any = {
      shopId,
    };

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (tag) {
      where.tags = { has: tag };
    }

    const customers = await prisma.customer.findMany({
      where,
      include: {
        loyaltyPoint: true,
        _count: {
          select: { sales: true },
        },
      },
      orderBy: {
        [sortBy]: sortOrder,
      },
    });

    const customerIds = customers.map((c) => c.id);
    const unpaidGroups = customerIds.length
      ? await prisma.sale.groupBy({
          by: ['customerId'],
          where: {
            shopId,
            customerId: { in: customerIds },
            outstandingBalance: { gt: 0 },
          },
          _sum: { outstandingBalance: true },
          _count: { id: true },
        })
      : [];

    const debtByCustomer = new Map(
      unpaidGroups
        .filter((g) => g.customerId)
        .map((g) => [
          g.customerId as string,
          {
            outstandingBalance: Number(g._sum.outstandingBalance || 0),
            unpaidOrdersCount: g._count.id,
          },
        ])
    );

    const enriched = customers.map((c) => {
      const debt = debtByCustomer.get(c.id);
      return {
        ...c,
        totalSpent: Number(c.totalSpent),
        creditLimit: Number(c.creditLimit),
        outstandingBalance: debt?.outstandingBalance || 0,
        unpaidOrdersCount: debt?.unpaidOrdersCount || 0,
      };
    });

    return NextResponse.json({ customers: enriched });
  } catch (error) {
    console.error('Get customers error:', error);
    return NextResponse.json({ error: 'Failed to fetch customers' }, { status: 500 });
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
    const { name, email, phone, address, notes, tags, creditApproved, creditLimit, creditDueDays, priceListId } = body;

    if (!name) {
      return NextResponse.json({ error: 'Customer name is required' }, { status: 400 });
    }
    if (priceListId) {
      const priceList = await prisma.priceList.findFirst({ where: { id: priceListId, shopId }, select: { id: true } });
      if (!priceList) return NextResponse.json({ error: 'Price list not found' }, { status: 404 });
    }

    // Check for duplicate phone or email
    if (phone || email) {
      const existing = await prisma.customer.findFirst({
        where: {
          shopId,
          OR: [
            ...(phone ? [{ phone }] : []),
            ...(email ? [{ email }] : []),
          ],
        },
      });

      if (existing) {
        return NextResponse.json({
          error: 'Customer with this phone or email already exists',
        }, { status: 400 });
      }
    }

    const customer = await prisma.customer.create({
      data: {
        shopId,
        name,
        email,
        phone,
        address,
        notes,
        tags: tags || [],
        creditApproved: Boolean(creditApproved),
        creditLimit: Math.max(0, Number(creditLimit) || 0),
        creditDueDays: Math.max(1, Math.floor(Number(creditDueDays) || 7)),
        priceListId: priceListId || null,
      },
      include: {
        loyaltyPoint: true,
      },
    });

    // Create loyalty points entry
    await prisma.loyaltyPoint.create({
      data: {
        customerId: customer.id,
        points: 0,
        tier: 'bronze',
      },
    });

    return NextResponse.json({ customer }, { status: 201 });
  } catch (error) {
    console.error('Create customer error:', error);
    return NextResponse.json({ error: 'Failed to create customer' }, { status: 500 });
  }
}
