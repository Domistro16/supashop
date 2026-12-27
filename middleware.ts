import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const config = {
    matcher: [
        /*
         * Match all paths except for:
         * 1. /api routes
         * 2. /_next (Next.js internals)
         * 3. /_static (inside /public)
         * 4. all root files inside /public (e.g. /favicon.ico)
         */
        "/((?!api/|_next/|_static/|_vercel|[\\w-]+\\.\\w+).*)",
    ],
}

const EXCLUDED_PATHS = [
    '/auth/',
    '/dashboard',
    '/pos',
    '/reconciliation',
    '/bank-reconciliation',
    '/products',
    '/sales',
    '/customers',
    '/staff',
    '/suppliers',
    '/purchase-orders',
    '/reports',
    '/roles',
    '/profile',
    '/calendar',
    '/onboarding',
]

function extractShopSubdomain(rawHost: string): string | null {
    const hostname = rawHost.split(':')[0].toLowerCase().trim()
    if (!hostname) return null

    const rootDomain = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || '').toLowerCase().trim()
    if (rootDomain) {
        if (hostname === rootDomain || hostname === `www.${rootDomain}` || hostname === `app.${rootDomain}`) {
            return null
        }
        if (hostname.endsWith(`.${rootDomain}`)) {
            const sub = hostname.slice(0, -(rootDomain.length + 1))
            return sub && !sub.includes('.') ? sub : null
        }
    }

    const parts = hostname.split('.')

    // Hosted platform preview/production domains (Cloudflare Pages/Workers, Vercel, Render, etc.)
    const isPlatformDomain =
        hostname.endsWith('.pages.dev') ||
        hostname.endsWith('.workers.dev') ||
        hostname.endsWith('.vercel.app') ||
        hostname.endsWith('.onrender.com') ||
        hostname.endsWith('.trycloudflare.com')

    if (isPlatformDomain) {
        // e.g. supashop.pages.dev (3 parts) = main app; hulop.supashop.pages.dev (4+ parts) = shop subdomain
        return parts.length > 3 ? parts[0] : null
    }

    if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
        return parts.length > 1 ? parts[0] : null
    }

    // Standard custom domain: supashop.com (2 parts) = main app; hulop.supashop.com (3+ parts) = subdomain
    if (parts.length > 2) {
        return parts[0]
    }

    return null
}

export default async function middleware(req: NextRequest) {
    const url = req.nextUrl
    const hostname = req.headers.get('x-forwarded-host') || req.headers.get('host') || ''
    const pathname = url.pathname

    if (EXCLUDED_PATHS.some((path) => pathname.startsWith(path))) {
        return NextResponse.next()
    }

    const subdomain = extractShopSubdomain(hostname)

    if (subdomain && subdomain !== 'www' && subdomain !== 'app') {
        return NextResponse.rewrite(new URL(`/shop/${subdomain}${pathname}`, req.url))
    }

    return NextResponse.next()
}
