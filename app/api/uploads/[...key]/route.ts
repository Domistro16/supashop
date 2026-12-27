import { NextRequest, NextResponse } from 'next/server';
import { getFromR2 } from '@/lib/r2Storage';

/**
 * Streams files stored in a private Cloudflare R2 bucket when R2_PUBLIC_URL
 * is not configured, with long-lived Cloudflare CDN cache headers.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ key: string[] }> }
) {
  try {
    const { key } = await context.params;
    const objectKey = Array.isArray(key) ? key.join('/') : '';

    if (!objectKey || objectKey.includes('..')) {
      return NextResponse.json({ error: 'Invalid file key' }, { status: 400 });
    }

    const object = await getFromR2(objectKey);
    if (!object.Body) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }

    const bytes = await object.Body.transformToByteArray();

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        'Content-Type': object.ContentType || 'application/octet-stream',
        'Cache-Control': object.CacheControl || 'public, max-age=31536000, immutable',
        ...(object.ETag ? { ETag: object.ETag } : {}),
      },
    });
  } catch (error: any) {
    const status = error?.$metadata?.httpStatusCode === 404 || error?.name === 'NoSuchKey' ? 404 : 500;
    return NextResponse.json(
      { error: status === 404 ? 'File not found' : 'Failed to fetch file from storage' },
      { status }
    );
  }
}
