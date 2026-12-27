# Migrating Supashop from Supabase to PostgreSQL + Cloudflare

Supashop no longer depends on `@supabase/supabase-js` or any Supabase service:
- **Database:** Standard PostgreSQL via Prisma (`DATABASE_URL`)
- **Auth:** Native JWT + bcrypt (`JWT_SECRET`, `JWT_REFRESH_SECRET`)
- **File Storage:** Cloudflare R2 via `@aws-sdk/client-s3` (`src/lib/r2Storage.ts`)
- **CDN / Routing:** Cloudflare DNS, Proxy, R2 Custom Domain, and Pages/Workers/Tunnel compatible middleware (`middleware.ts`)

---

## 1. Migrate Database (Supabase Postgres → Standalone PostgreSQL)

### Option A: Fresh PostgreSQL Database (Local Docker or Managed Postgres)
1. Start local Postgres (or provision Postgres on Railway, Render, Neon, VPS, RDS, etc.):
   ```bash
   docker compose up -d
   ```
2. Copy `.env.example` to `.env` and set `DATABASE_URL`.
3. Run all Prisma migrations (including the new financial reconciliation tables):
   ```bash
   npx prisma migrate deploy
   ```

### Option B: Copy Existing Data from Supabase Postgres
1. Export your existing `public` schema data from Supabase using the **direct** (port `5432`) Postgres connection string:
   ```bash
   pg_dump "$OLD_SUPABASE_DIRECT_DATABASE_URL" \
     --schema=public \
     --no-owner \
     --no-privileges \
     --format=custom \
     -f supashop-backup.dump
   ```
2. Restore into your new PostgreSQL database:
   ```bash
   pg_restore --dbname="$NEW_POSTGRES_DATABASE_URL" \
     --no-owner \
     --no-privileges \
     --clean \
     --if-exists \
     supashop-backup.dump
   ```
3. Apply the latest Supashop Prisma migrations:
   ```bash
   npx prisma migrate deploy
   ```

---

## 2. Configure Cloudflare R2 Storage (Replaces Supabase Storage)

1. In the **Cloudflare Dashboard → R2 Object Storage**, create a bucket named `supashop-uploads` (or any name you set in `R2_BUCKET_NAME`).
2. Go to **R2 → Manage R2 API Tokens → Create API Token**:
   - Permission: **Object Read & Write**
   - Scope: Apply to your `supashop-uploads` bucket
   - Copy **Account ID**, **Access Key ID**, and **Secret Access Key** into `.env`:
     ```env
     R2_ACCOUNT_ID=...
     R2_ACCESS_KEY_ID=...
     R2_SECRET_ACCESS_KEY=...
     R2_BUCKET_NAME=supashop-uploads
     ```
3. **Public vs. Private Bucket Delivery:**
   - **Recommended (Custom Domain via Cloudflare CDN):** In your R2 bucket settings, connect a custom domain like `https://cdn.yourdomain.com` and set `R2_PUBLIC_URL="https://cdn.yourdomain.com"`. Receipts will be served directly from Cloudflare's edge with zero egress fees.
   - **Private Bucket (Zero Extra Config):** Leave `R2_PUBLIC_URL=""`. Uploaded receipts will automatically be served through Supashop's built-in `/api/uploads/[...key]` endpoint with `Cache-Control: public, max-age=31536000, immutable`.

### Migrating Old Receipt Images from Supabase Storage (Optional)
If you have existing `proof_of_payment` images in Supabase's `proof-of-payment` bucket:
1. Download the objects from Supabase Storage and sync them into R2 under `proof-of-payment/` using `rclone` or `aws s3 sync --endpoint-url https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`.
2. Rewrite existing image URLs in Postgres:
   ```sql
   UPDATE sales
   SET proof_of_payment = REPLACE(
     proof_of_payment,
     'https://<OLD_PROJECT>.supabase.co/storage/v1/object/public/proof-of-payment/',
     'https://cdn.yourdomain.com/proof-of-payment/'
   )
   WHERE proof_of_payment LIKE '%supabase.co%';

   UPDATE installments
   SET proof_of_payment = REPLACE(
     proof_of_payment,
     'https://<OLD_PROJECT>.supabase.co/storage/v1/object/public/proof-of-payment/',
     'https://cdn.yourdomain.com/proof-of-payment/'
   )
   WHERE proof_of_payment LIKE '%supabase.co%';
   ```

---

## 3. Cloudflare Domain & Storefront Subdomains

1. Add your domain (e.g. `supashop.com`) to Cloudflare DNS.
2. Point `@` (root) and `*` (wildcard for per-shop storefronts like `mystore.supashop.com`) to your Next.js deployment (via Cloudflare Tunnel, Cloudflare Workers/OpenNext, or proxied origin server).
3. Set `NEXT_PUBLIC_ROOT_DOMAIN="supashop.com"` in your environment variables so `middleware.ts` routes shop subdomains cleanly while keeping the main dashboard on the root domain.
