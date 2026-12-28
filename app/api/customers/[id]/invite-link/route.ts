import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { prisma } from '@server/prisma';
import { verifyAuth, getShopId } from '@server/middleware/auth';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await verifyAuth(request);
    if (!auth.user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const shopId = getShopId(request);
    if (!shopId) {
      return NextResponse.json({ error: 'Shop context required' }, { status: 400 });
    }

    const shop = await prisma.shop.findFirst({
      where: {
        id: shopId,
        OR: [
          { ownerId: auth.user.id },
          { staff: { some: { userId: auth.user.id, isActive: true } } },
        ],
      },
      select: { id: true, name: true },
    });

    if (!shop) {
      return NextResponse.json({ error: 'You do not have access to this shop' }, { status: 403 });
    }

    const { id } = await params;
    const customer = await prisma.customer.findFirst({
      where: { id, shopId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        password: true,
      },
    });

    if (!customer) {
      return NextResponse.json({ error: 'Customer / company not found' }, { status: 404 });
    }

    const secret = process.env.JWT_SECRET || 'customer-secret-key';
    const token = jwt.sign(
      {
        purpose: 'customer_portal_invite',
        customerId: customer.id,
        shopId: shop.id,
      },
      secret,
      { expiresIn: '14d' }
    );

    const shopSlug = encodeURIComponent(shop.name.trim().toLowerCase().replace(/\s+/g, '-'));
    const path = `/shop/${shopSlug}/activate?token=${encodeURIComponent(token)}`;

    const origin =
      request.headers.get('origin') ||
      (request.headers.get('host')
        ? `${request.headers.get('x-forwarded-proto') || 'https'}://${request.headers.get('host')}`
        : '');

    const inviteUrl = origin ? `${origin}${path}` : path;

    const whatsappMessage = [
      `Hello ${customer.name},`,
      '',
      `You can now place orders online, view your invoices, and track your account with *${shop.name}* directly on our client ordering portal.`,
      '',
      `Activate your account here (valid for 14 days):`,
      inviteUrl,
      '',
      `Your existing order history and account details are already linked.`,
    ].join('\n');

    return NextResponse.json({
      inviteUrl,
      path,
      expiresInDays: 14,
      hasPassword: Boolean(customer.password),
      shopName: shop.name,
      customerName: customer.name,
      whatsappMessage,
    });
  } catch (error) {
    console.error('Create customer invite link error:', error);
    return NextResponse.json({ error: 'Failed to generate portal invite link' }, { status: 500 });
  }
}
