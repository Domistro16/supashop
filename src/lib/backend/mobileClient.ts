import { NextRequest } from 'next/server';

const MOBILE_CLIENT_HEADER = 'x-supashop-client';
const REFRESH_TOKEN_HEADER = 'x-refresh-token';

/**
 * Mobile clients explicitly opt in to token-in-body authentication. Browser
 * clients continue to use the existing httpOnly refresh-token cookie flow.
 */
export function isMobileClient(request: Request): boolean {
  return request.headers.get(MOBILE_CLIENT_HEADER)?.trim().toLowerCase() === 'mobile';
}

/**
 * Read a refresh token supplied by an opted-in native client. This is never
 * used for browser requests, so a browser request cannot opt into a token
 * response merely by including a JSON body.
 */
export async function getMobileRefreshToken(request: NextRequest): Promise<string | null> {
  const headerToken = normalizeToken(request.headers.get(REFRESH_TOKEN_HEADER));
  if (headerToken) {
    return headerToken;
  }

  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== 'object') {
      return null;
    }

    const refreshToken = (body as { refreshToken?: unknown; token?: unknown }).refreshToken
      ?? (body as { token?: unknown }).token;

    return normalizeToken(refreshToken);
  } catch {
    return null;
  }
}

function normalizeToken(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const token = value.trim();
  // Refresh tokens are currently 64-character hex strings. Keeping a small
  // upper bound also avoids accepting arbitrarily large request values.
  return token.length > 0 && token.length <= 512 ? token : null;
}
