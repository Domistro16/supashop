import { NextRequest, NextResponse } from 'next/server';
import { revokeRefreshToken } from '@server/backend/token';
import { getMobileRefreshToken, isMobileClient } from '@server/backend/mobileClient';
import { cookies } from 'next/headers';

export async function POST(request: NextRequest) {
  try {
    const mobileClient = isMobileClient(request);
    const cookieStore = mobileClient ? null : await cookies();
    const refreshToken = mobileClient
      ? await getMobileRefreshToken(request)
      : cookieStore?.get('refreshToken')?.value;

    if (refreshToken) {
      // Revoke the token
      await revokeRefreshToken(refreshToken);
    }

    // Only browser requests manage the refresh-token cookie. Mobile logout is
    // authenticated by its explicitly supplied refresh token.
    if (!mobileClient && cookieStore) {
      cookieStore.delete('refreshToken');
    }

    return NextResponse.json({ message: 'Logged out successfully' });
  } catch (error) {
    console.error('Logout error:', error);
    return NextResponse.json(
      { error: 'Failed to logout' },
      { status: 500 }
    );
  }
}
