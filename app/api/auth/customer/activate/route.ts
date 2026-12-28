import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { prisma } from '@server/prisma';

interface InviteTokenPayload {
  purpose?: string;
  customerId?: string;
  shopId?: string;
}

function verifyInviteToken(token: string): { customerId: string; shopId: string } {
  const secret = process.env.JWT_SECRET || 'customer-secret-key';
  const decoded = jwt.verify(token, secret) as InviteTokenPayload;
  if (
    decoded?.purpose !== 'customer_portal_invite' ||
    !decoded.customerId ||
    !decoded.shopId
  ) {
    throw new Error('Invalid invite link');
  }
  return { customerId: decoded.customerId, shopId: decoded.shopId };
}

export async function GET(request: NextRequest) {
  try {
    const token = new URL(request.url).searchParams.get('token') || '';
    if (!token) {
      return NextResponse.json({ error: 'Invite token is required' }, { status: 400 });
    }

    let payload: { customerId: string; shopId: string };
    try {
      payload = verifyInviteToken(token);
    } catch {
      return NextResponse.json(
        { error: 'This invite link is invalid or has expired. Ask the shop to send a fresh invite.' },
        { status: 400 }
      );
    }

    const customer = await prisma.customer.findFirst({
      where: { id: payload.customerId, shopId: payload.shopId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        address: true,
        creditApproved: true,
        creditLimit: true,
        creditDueDays: true,
        password: true,
        shop: {
          select: { id: true, name: true, address: true },
        },
      },
    });

    if (!customer) {
      return NextResponse.json({ error: 'Account not found for this invite link' }, { status: 404 });
    }

    return NextResponse.json({
      customer: {
        id: customer.id,
        name: customer.name,
        email: customer.email || '',
        phone: customer.phone || '',
        address: customer.address || '',
        creditApproved: customer.creditApproved,
        creditLimit: Number(customer.creditLimit || 0),
        creditDueDays: customer.creditDueDays,
        hasPassword: Boolean(customer.password),
      },
      shop: customer.shop,
    });
  } catch (error) {
    console.error('Validate customer invite error:', error);
    return NextResponse.json({ error: 'Failed to validate invite link' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const token = typeof body.token === 'string' ? body.token : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!token) {
      return NextResponse.json({ error: 'Invite token is required' }, { status: 400 });
    }

    let payload: { customerId: string; shopId: string };
    try {
      payload = verifyInviteToken(token);
    } catch {
      return NextResponse.json(
        { error: 'This invite link is invalid or has expired. Ask the shop to send a fresh invite.' },
        { status: 400 }
      );
    }

    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'Please enter a valid email address for signing in' }, { status: 400 });
    }

    if (password.length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 });
    }

    const existing = await prisma.customer.findFirst({
      where: { id: payload.customerId, shopId: payload.shopId },
      select: { id: true, name: true, phone: true },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Account not found for this invite link' }, { status: 404 });
    }

    // Ensure no other customer in this shop already owns this email
    const emailConflict = await prisma.customer.findFirst({
      where: {
        shopId: payload.shopId,
        email: { equals: email, mode: 'insensitive' },
        id: { not: existing.id },
      },
      select: { id: true },
    });

    if (emailConflict) {
      return NextResponse.json(
        { error: 'Another customer account already uses this email address' },
        { status: 400 }
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const updated = await prisma.customer.update({
      where: { id: existing.id },
      data: {
        email,
        ...(phone ? { phone } : {}),
        password: hashedPassword,
      },
      select: { id: true, name: true, email: true, phone: true },
    });

    const authToken = jwt.sign(
      { customerId: updated.id, email: updated.email },
      process.env.JWT_SECRET || 'customer-secret-key',
      { expiresIn: '7d' }
    );

    return NextResponse.json({
      success: true,
      token: authToken,
      customerId: updated.id,
      customer: updated,
    });
  } catch (error) {
    console.error('Activate customer portal error:', error);
    return NextResponse.json({ error: 'Failed to activate account' }, { status: 500 });
  }
}
