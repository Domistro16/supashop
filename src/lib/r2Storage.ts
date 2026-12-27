import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';

const globalForR2 = globalThis as unknown as {
  r2Client?: S3Client;
};

export const R2_BUCKET =
  process.env.R2_BUCKET_NAME ||
  process.env.CLOUDFLARE_R2_BUCKET ||
  'supashop-uploads';

function getR2Endpoint(): string {
  if (process.env.R2_ENDPOINT) {
    return process.env.R2_ENDPOINT.replace(/\/$/, '');
  }
  const accountId =
    process.env.R2_ACCOUNT_ID || process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!accountId) {
    throw new Error(
      'Cloudflare R2 is not configured: set R2_ACCOUNT_ID (or R2_ENDPOINT), R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY.'
    );
  }
  return `https://${accountId}.r2.cloudflarestorage.com`;
}

/**
 * Lazily initializes the Cloudflare R2 S3-compatible client on first use
 * so build-time static analysis never fails when env vars are omitted.
 */
export function getR2Client(): S3Client {
  if (globalForR2.r2Client) return globalForR2.r2Client;

  const accessKeyId =
    process.env.R2_ACCESS_KEY_ID || process.env.CLOUDFLARE_R2_ACCESS_KEY_ID;
  const secretAccessKey =
    process.env.R2_SECRET_ACCESS_KEY ||
    process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY;

  if (!accessKeyId || !secretAccessKey) {
    throw new Error(
      'Cloudflare R2 credentials missing: set R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY.'
    );
  }

  const client = new S3Client({
    region: 'auto',
    endpoint: getR2Endpoint(),
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  if (process.env.NODE_ENV !== 'production') {
    globalForR2.r2Client = client;
  }

  return client;
}

/**
 * Uploads an object to Cloudflare R2 and returns either the configured public
 * Cloudflare CDN/R2 URL (R2_PUBLIC_URL) or the built-in `/api/uploads/<key>` proxy URL.
 */
export async function uploadToR2(params: {
  key: string;
  body: Uint8Array;
  contentType: string;
  cacheControl?: string;
}): Promise<{ key: string; url: string }> {
  const client = getR2Client();
  const normalizedKey = params.key.replace(/^\/+/, '');

  await client.send(
    new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: normalizedKey,
      Body: params.body,
      ContentType: params.contentType,
      CacheControl: params.cacheControl || 'public, max-age=31536000, immutable',
    })
  );

  const publicBase = (
    process.env.R2_PUBLIC_URL ||
    process.env.CLOUDFLARE_R2_PUBLIC_URL ||
    ''
  ).replace(/\/$/, '');

  const url = publicBase
    ? `${publicBase}/${normalizedKey}`
    : `/api/uploads/${normalizedKey}`;

  return { key: normalizedKey, url };
}

/**
 * Fetches an object from Cloudflare R2 (used by the `/api/uploads/[...key]` route
 * when the R2 bucket is kept private).
 */
export async function getFromR2(key: string) {
  const client = getR2Client();
  const normalizedKey = key.replace(/^\/+/, '');

  const response = await client.send(
    new GetObjectCommand({
      Bucket: R2_BUCKET,
      Key: normalizedKey,
    })
  );

  return response;
}

/**
 * Deletes an object from Cloudflare R2.
 */
export async function deleteFromR2(key: string) {
  const client = getR2Client();
  const normalizedKey = key.replace(/^\/+/, '');

  await client.send(
    new DeleteObjectCommand({
      Bucket: R2_BUCKET,
      Key: normalizedKey,
    })
  );
}
