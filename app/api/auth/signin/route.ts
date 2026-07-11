import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@server/prisma';
import { comparePassword, generateToken } from '@server/utils/auth';
import { createRefreshToken } from '@server/backend/token';
import { isMobileClient } from '@server/backend/mobileClient';
import { cookies } from 'next/headers';

export async function POST(request: NextRequest) {
  try {
    const mobileClient = isMobileClient(request);
    const body = await request.json();
    const { email, password } = body;

    // Validate input
    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email and password are required' },
        { status: 400 }
      );
    }

    // Find user
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      return NextResponse.json(
        { error: 'Invalid email or password' },
        { status: 401 }
      );
    }

    // Verify password
    const isValidPassword = await comparePassword(password, user.passwordHash);

    if (!isValidPassword) {
      return NextResponse.json(
        { error: 'Invalid email or password' },
        { status: 401 }
      );
    }

    // Get user's shops and roles
    const staffShops = await prisma.staffShop.findMany({
      where: {
        userId: user.id,
        isActive: true,
      },
      include: {
        shop: true,
        role: {
          include: {
            rolePermissions: {
              include: {
                permission: true,
              },
            },
          },
        },
      },
    });

    // Generate JWT token
    const token = generateToken({
      userId: user.id,
      email: user.email,
      name: user.name,
    });

    // Create refresh token
    const { token: refreshToken, expiresAt } = await createRefreshToken(user.id);

    // Browser clients retain the existing httpOnly cookie flow. A native
    // client opts in explicitly and receives its token in the response below.
    if (!mobileClient) {
      const isProduction = process.env.NODE_ENV === 'production';
      const cookieStore = await cookies();
      cookieStore.set('refreshToken', refreshToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: isProduction,
        maxAge: 30 * 24 * 60 * 60, // 30 days in seconds
        path: '/',
      });
    }

    // Format shops with roles and permissions
    const shops = staffShops.map((staffShop) => ({
      id: staffShop.shop.id,
      name: staffShop.shop.name,
      role: staffShop.role.name,
      permissions: staffShop.role.rolePermissions.map((rp) => rp.permission.name),
    }));

    // Return response
    const response = {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
      token,
      shops,
      ...(mobileClient && {
        refreshToken,
        refreshTokenExpiresAt: expiresAt.toISOString(),
      }),
    };

    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    console.error('Sign in error:', error);
    return NextResponse.json(
      { error: 'Failed to sign in' },
      { status: 500 }
    );
  }
}
