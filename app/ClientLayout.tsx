'use client'

import { useEffect, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { HelmetProvider } from 'react-helmet-async'
import { SidebarProvider } from '@/context/SidebarContext'
import { ThemeProvider } from '@/context/ThemeContext'
import { UserProvider } from '@/context/UserContext'
import { DataRefreshProvider } from '@/context/DataRefreshContext'
import { AuthProvider } from '@/auth'
import AppLayout from '@/layout/AppLayout'
import Spinner from '@/components/ui/Spinner'
import { Toaster } from 'react-hot-toast'
import { Toaster as SonnerToaster } from '@/components/ui/sonner'
import OnboardingGate from '@/components/common/OnboardingGate'

export default function ClientLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const [isAuthPage, setIsAuthPage] = useState(false)
  const [isStorefront, setIsStorefront] = useState(false)
  const [isFullscreenPage, setIsFullscreenPage] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  useEffect(() => {
    // Register Service Worker for PWA
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker
          .register('/sw.js')
          .then((registration) => {
            console.log('SW registered: ', registration);
          })
          .catch((registrationError) => {
            console.log('SW registration failed: ', registrationError);
          });
      });
    }
  }, []);

  useEffect(() => {
    // Detect if we're on a storefront subdomain
    const hostname = window.location.hostname.toLowerCase()
    const parts = hostname.split('.')
    const rootDomain = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || '').toLowerCase().trim()
    const isPlatformDomain =
      hostname.endsWith('.pages.dev') ||
      hostname.endsWith('.workers.dev') ||
      hostname.endsWith('.vercel.app') ||
      hostname.endsWith('.onrender.com') ||
      hostname.endsWith('.trycloudflare.com')

    let subdomain: string | null = null
    if (rootDomain && hostname.endsWith(`.${rootDomain}`)) {
      const candidate = hostname.slice(0, -(rootDomain.length + 1))
      subdomain = candidate && !candidate.includes('.') ? candidate : null
    } else if (rootDomain && hostname === rootDomain) {
      subdomain = null
    } else if (isPlatformDomain) {
      subdomain = parts.length > 3 ? parts[0] : null
    } else if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
      subdomain = parts.length > 1 ? parts[0] : null
    } else {
      subdomain = parts.length > 2 ? parts[0] : null
    }
    const isShopSubdomain = Boolean(subdomain && subdomain !== 'www' && subdomain !== 'app')

    // Only treat as storefront if on subdomain AND not on an excluded path (auth, dashboard, etc.)
    const excludedPaths = ['/auth/', '/dashboard', '/pos', '/reconciliation', '/bank-reconciliation', '/products', '/sales', '/customers', '/staff', '/suppliers', '/purchase-orders', '/reports', '/roles', '/profile', '/calendar', '/onboarding']
    const isExcludedPath = excludedPaths.some(path => pathname.startsWith(path))
    const isActualStorefront = (isShopSubdomain || pathname.startsWith('/shop/')) && !isExcludedPath
    setIsStorefront(isActualStorefront)

    const authPages = ['/auth/signin', '/auth/signup', '/']
    const fullscreenPages = ['/onboarding']
    const isAuth = authPages.includes(pathname)
    const isFullscreen = fullscreenPages.some((p) => pathname.startsWith(p))
    const isPublicPage = isAuth || isActualStorefront
    setIsAuthPage(isPublicPage)
    setIsFullscreenPage(isFullscreen)

    // Check authentication
    const token = localStorage.getItem('auth_token')
    setIsAuthenticated(!!token)

    // Redirect unauthenticated users to signin (except for auth pages, root, and shop subdomains)
    if (!token && !isPublicPage) {
      router.push('/auth/signin')
    } else {
      setIsLoading(false)
    }
  }, [pathname, router])

  // Show loading spinner while checking auth
  if (isLoading && !isAuthPage && !isStorefront) {
    return (
      <HelmetProvider>
        <ThemeProvider>
          <Spinner size="lg" />
        </ThemeProvider>
      </HelmetProvider>
    )
  }

  // Storefront routes get minimal layout - they have their own layout in app/shop/
  if (isStorefront) {
    return (
      <ThemeProvider>
        {children}
      </ThemeProvider>
    )
  }

  if (isAuthPage) {
    return (
      <HelmetProvider>
        <ThemeProvider>
          <AuthProvider>
            <Toaster
              position="top-right"
              containerStyle={{ zIndex: 200000, top: 16, right: 16 }}
              toastOptions={{
                duration: 4000,
                style: {
                  background: '#111827',
                  color: '#fff',
                  borderRadius: '12px',
                  fontSize: '13px',
                  padding: '10px 14px',
                  boxShadow: '0 10px 30px -5px rgba(0, 0, 0, 0.25)',
                },
                success: { duration: 3000, iconTheme: { primary: '#10b981', secondary: '#fff' } },
                error: { duration: 4000, iconTheme: { primary: '#ef4444', secondary: '#fff' } },
              }}
            />
            <SonnerToaster position="top-right" />
            {children}
          </AuthProvider>
        </ThemeProvider>
      </HelmetProvider>
    )
  }

  if (isFullscreenPage) {
    return (
      <HelmetProvider>
        <ThemeProvider>
          <AuthProvider>
            <UserProvider>
              <Toaster
                position="top-right"
                containerStyle={{ zIndex: 200000, top: 16, right: 16 }}
                toastOptions={{
                  duration: 4000,
                  style: {
                    background: '#111827',
                    color: '#fff',
                    borderRadius: '12px',
                    fontSize: '13px',
                    padding: '10px 14px',
                    boxShadow: '0 10px 30px -5px rgba(0, 0, 0, 0.25)',
                  },
                  success: { duration: 3000, iconTheme: { primary: '#10b981', secondary: '#fff' } },
                  error: { duration: 4000, iconTheme: { primary: '#ef4444', secondary: '#fff' } },
                }}
              />
              <SonnerToaster position="top-right" />
              {children}
            </UserProvider>
          </AuthProvider>
        </ThemeProvider>
      </HelmetProvider>
    )
  }

  return (
    <HelmetProvider>
      <ThemeProvider>
        <AuthProvider>
          <UserProvider>
            <SidebarProvider>
              <DataRefreshProvider>
                <Toaster
                  position="top-right"
                  containerStyle={{ zIndex: 200000, top: 76, right: 20 }}
                  toastOptions={{
                    duration: 4000,
                    style: {
                      background: '#111827',
                      color: '#fff',
                      borderRadius: '12px',
                      fontSize: '13px',
                      padding: '10px 14px',
                      boxShadow: '0 10px 30px -5px rgba(0, 0, 0, 0.25)',
                    },
                    success: { duration: 3000, iconTheme: { primary: '#10b981', secondary: '#fff' } },
                    error: { duration: 4000, iconTheme: { primary: '#ef4444', secondary: '#fff' } },
                  }}
                />
                <SonnerToaster position="top-right" offset={76} />
                <OnboardingGate>
                  <AppLayout>{children}</AppLayout>
                </OnboardingGate>
              </DataRefreshProvider>
            </SidebarProvider>
          </UserProvider>
        </AuthProvider>
      </ThemeProvider>
    </HelmetProvider>
  )
}
