'use client';

import { useState } from "react";
import Link from "next/link";
import { useNavigate } from "@/lib/react-router-compat";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
  AlertCircle,
  Info,
} from "lucide-react";
import api from "@/lib/api";
import { toast } from "sonner";
import { useAuth } from "@/auth";

export default function SignInForm() {
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showResetHelp, setShowResetHelp] = useState(false);

  const navigate = useNavigate();
  const { refreshAuth } = useAuth();

  const signInWithEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setLoading(true);

    try {
      await api.auth.signIn(email.trim(), password);
      toast.success("Welcome back!");
      await refreshAuth();
      navigate("/");
    } catch (error: any) {
      console.error("Sign in error:", error);
      const message =
        error?.message || "Invalid email or password. Please try again.";
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full">
      {/* Heading */}
      <div className="mb-8">
        <h1 className="text-[30px] sm:text-[34px] font-semibold tracking-[-0.03em] leading-tight text-gray-950 dark:text-white">
          Welcome back
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-gray-500 dark:text-gray-400">
          Sign in to access your daily cashbook, stock ledger, and shop
          operations.
        </p>
      </div>

      {/* Inline Error Alert */}
      {errorMessage && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Sign In Form */}
      <form onSubmit={signInWithEmail} className="space-y-5" noValidate>
        <div>
          <label
            htmlFor="signin-email"
            className="mb-1.5 block text-[13px] font-medium text-gray-700 dark:text-gray-300"
          >
            Email address
          </label>
          <div className="relative">
            <Mail
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-gray-500"
            />
            <input
              id="signin-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="name@company.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              className="h-12 w-full rounded-xl border border-gray-200 bg-white pl-10 pr-4 text-sm text-gray-900 placeholder:text-gray-400 shadow-xs transition-all focus:border-gray-900 focus:outline-none focus:ring-4 focus:ring-gray-900/5 dark:border-white/10 dark:bg-gray-900/80 dark:text-white dark:placeholder:text-gray-500 dark:focus:border-brand-400 dark:focus:ring-brand-500/15"
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="signin-password"
              className="block text-[13px] font-medium text-gray-700 dark:text-gray-300"
            >
              Password
            </label>
            <button
              type="button"
              onClick={() => setShowResetHelp((prev) => !prev)}
              className="text-xs font-medium text-brand-600 transition-colors hover:text-brand-700 dark:text-brand-400 dark:hover:text-brand-300"
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <Lock
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-gray-500"
            />
            <input
              id="signin-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              placeholder="Enter your password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              className="h-12 w-full rounded-xl border border-gray-200 bg-white pl-10 pr-11 text-sm text-gray-900 placeholder:text-gray-400 shadow-xs transition-all focus:border-gray-900 focus:outline-none focus:ring-4 focus:ring-gray-900/5 dark:border-white/10 dark:bg-gray-900/80 dark:text-white dark:placeholder:text-gray-500 dark:focus:border-brand-400 dark:focus:ring-brand-500/15"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:text-gray-500 dark:hover:bg-white/5 dark:hover:text-gray-300"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Inline Password Reset Guidance (avoids broken 404 link) */}
        {showResetHelp && (
          <div className="flex items-start gap-2.5 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-3 text-xs leading-relaxed text-gray-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-300">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" />
            <span>
              Staff members can ask their shop owner or manager to issue a fresh
              invite or reset access from <strong>Team &amp; Access</strong>.
            </span>
          </div>
        )}

        {/* Keep Signed In */}
        <label
          htmlFor="signin-remember"
          className="inline-flex cursor-pointer select-none items-center gap-2.5"
        >
          <input
            id="signin-remember"
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="h-4 w-4 rounded border-gray-300 text-gray-950 focus:ring-gray-900/20 dark:border-gray-700 dark:bg-gray-900 dark:text-brand-500 dark:focus:ring-brand-500/30"
          />
          <span className="text-sm text-gray-600 dark:text-gray-400">
            Keep me signed in on this device
          </span>
        </label>

        {/* Primary Submit CTA */}
        <button
          id="signin-submit"
          type="submit"
          disabled={loading || !email.trim() || !password}
          className="group relative inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gray-950 px-5 text-sm font-medium text-white shadow-sm transition-all duration-150 hover:bg-gray-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-brand-500 dark:hover:bg-brand-600"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Signing in...</span>
            </>
          ) : (
            <>
              <span>Sign in</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
            </>
          )}
        </button>
      </form>

      {/* Create Account Footer */}
      <div className="mt-8 border-t border-gray-200/80 pt-6 dark:border-white/10">
        <p className="text-center text-sm text-gray-500 dark:text-gray-400 sm:text-left">
          Don&apos;t have a shop account yet?{" "}
          <Link
            href="/auth/signup"
            className="font-medium text-gray-950 underline decoration-gray-300 underline-offset-4 transition-colors hover:decoration-gray-950 dark:text-white dark:decoration-white/30 dark:hover:decoration-white"
          >
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}
