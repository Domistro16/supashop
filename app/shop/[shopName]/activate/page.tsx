'use client';

import { useEffect, useState, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';
import {
  Building2,
  Mail,
  Phone,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Loader2,
  ArrowLeft,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface InvitePreview {
  customer: {
    id: string;
    name: string;
    email: string;
    phone: string;
    address: string;
    creditApproved: boolean;
    creditLimit: number;
    creditDueDays: number;
    hasPassword: boolean;
  };
  shop: {
    id: string;
    name: string;
    address: string | null;
  };
}

function ActivateAccountContent() {
  const { shopName } = useParams<{ shopName: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';

  const [loading, setLoading] = useState(true);
  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const loadInvite = async () => {
      if (!token) {
        setError('Missing invite token. Please use the full invite link sent by the shop.');
        setLoading(false);
        return;
      }
      try {
        const res = await fetch(`/api/auth/customer/activate?token=${encodeURIComponent(token)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Invalid or expired invite link');
        setInvite(data);
        setEmail(data.customer.email || '');
        setPhone(data.customer.phone || '');
      } catch (err: any) {
        setError(err?.message || 'Unable to verify invite link');
      } finally {
        setLoading(false);
      }
    };
    loadInvite();
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      toast.error('Please enter a valid email address');
      return;
    }
    if (password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    if (password !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/customer/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          email: email.trim(),
          phone: phone.trim() || undefined,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Activation failed');

      localStorage.setItem('customer_token', data.token);
      localStorage.setItem('customer_id', data.customerId);

      toast.success(`Welcome, ${data.customer.name}! Your ordering portal is ready.`);
      router.push(`/shop/${shopName}`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to activate portal account');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (error || !invite) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-8 text-center shadow-lg">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">Invite Link Unavailable</h1>
          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
            {error || 'This invite link is invalid or has expired.'}
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <Button asChild>
              <Link href={`/shop/${shopName}/signin`}>Already activated? Sign In</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/shop/${shopName}`}>Browse Storefront</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md">
        <Link
          href={`/shop/${shopName}`}
          className="inline-flex items-center text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white mb-6 text-sm transition-colors"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to {invite.shop.name}
        </Link>

        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-gray-200 dark:border-gray-700 p-6 sm:p-8">
          <div className="text-center mb-6">
            <div className="w-14 h-14 bg-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-md">
              <Building2 className="w-7 h-7 text-white" />
            </div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              {invite.shop.name} Client Portal
            </p>
            <h1 className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">
              {invite.customer.hasPassword ? 'Reset Portal Password' : 'Activate Your Account'}
            </h1>
            <p className="text-gray-500 dark:text-gray-400 mt-1.5 text-sm">
              Your company portfolio for <strong className="text-gray-800 dark:text-gray-100">{invite.customer.name}</strong> is ready. Set a password to order online and view your invoices.
            </p>
          </div>

          <div className="mb-5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Linked to <strong>{invite.customer.name}</strong>
              {invite.customer.creditApproved ? ` · ${invite.customer.creditDueDays}-day credit terms` : ''}
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="activate-email" className="text-gray-700 dark:text-gray-300">
                Work / Login Email *
              </Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  id="activate-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="procurement@company.com"
                  className="pl-10 h-11 dark:bg-gray-900 dark:border-gray-600"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="activate-phone" className="text-gray-700 dark:text-gray-300">
                Phone Number
              </Label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  id="activate-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="080..."
                  className="pl-10 h-11 dark:bg-gray-900 dark:border-gray-600"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="activate-password" className="text-gray-700 dark:text-gray-300">
                Create Password *
              </Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  id="activate-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="pl-10 pr-10 h-11 dark:bg-gray-900 dark:border-gray-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="activate-confirm" className="text-gray-700 dark:text-gray-300">
                Confirm Password *
              </Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  id="activate-confirm"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="pl-10 h-11 dark:bg-gray-900 dark:border-gray-600"
                />
              </div>
            </div>

            <Button type="submit" disabled={submitting} className="w-full h-11 gap-2 mt-2">
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Activating Portal...
                </>
              ) : (
                <>
                  Activate &amp; Enter Storefront
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </form>

          <p className="mt-5 text-center text-xs text-gray-500 dark:text-gray-400">
            Already set your password?{' '}
            <Link href={`/shop/${shopName}/signin`} className="text-blue-600 hover:underline font-medium">
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function CustomerActivatePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[75vh] flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        </div>
      }
    >
      <ActivateAccountContent />
    </Suspense>
  );
}
