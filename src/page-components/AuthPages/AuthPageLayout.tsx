'use client';

import React from "react";
import Link from "next/link";
import { Moon, Sun, CheckCircle2 } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";

const SAMPLE_LEDGER = [
  {
    company: "Royal Palm Hotel Ltd",
    detail: "45.5 kg · Bank Transfer",
    amount: "₦341,250",
    status: "Matched",
    statusClass: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  },
  {
    company: "Savannah Grill & Catering",
    detail: "28.0 kg · Credit (14d)",
    amount: "₦238,000",
    status: "Owing",
    statusClass: "text-amber-300 bg-amber-500/10 border-amber-500/20",
  },
  {
    company: "Grandview Suites",
    detail: "62.25 kg · Bank Transfer",
    amount: "₦466,875",
    status: "Matched",
    statusClass: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  },
];

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { theme, toggleTheme } = useTheme();
  const year = new Date().getFullYear();

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-12 bg-[#FAFBFC] dark:bg-[#0B0F17] text-gray-900 dark:text-gray-100">
      {/* Left Column: Auth Form Workspace */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between min-h-screen px-6 py-6 sm:px-10 lg:px-12 xl:px-14">
        {/* Top Bar */}
        <header className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 group focus:outline-none"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white dark:bg-gray-900 shadow-sm ring-1 ring-gray-200/80 dark:ring-white/10 transition-transform duration-200 group-hover:scale-[1.03]">
              <img
                src="/logo.png"
                alt="Supashop"
                className="h-6 w-6 rounded-md object-contain"
              />
            </span>
            <span className="text-[19px] font-semibold tracking-[-0.025em] text-gray-950 dark:text-white">
              Supashop
            </span>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-gray-200/90 bg-white text-gray-600 shadow-xs transition-colors hover:bg-gray-100 hover:text-gray-900 dark:border-white/10 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-white"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </header>

        {/* Centered Form Slot */}
        <main className="w-full max-w-[408px] mx-auto my-auto py-10">
          {children}
        </main>

        {/* Quiet Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-400 dark:text-gray-500">
          <span>© {year} Supashop</span>
          <span>Daily Cashbook · Stock · Bank Reconciliation</span>
        </footer>
      </div>

      {/* Right Column: Editorial Brand & Live Operations Preview */}
      <aside className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative overflow-hidden bg-[#0D131F] text-white flex-col justify-between p-12 xl:p-16 border-l border-white/[0.06]">
        {/* Soft architectural depth lighting (no grid lines, no neon glow) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-40 -right-32 h-[540px] w-[540px] rounded-full opacity-40 blur-3xl"
          style={{
            background:
              "radial-gradient(circle, rgba(59, 130, 246, 0.28) 0%, rgba(13, 19, 31, 0) 70%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-48 -left-24 h-[480px] w-[480px] rounded-full opacity-35 blur-3xl"
          style={{
            background:
              "radial-gradient(circle, rgba(16, 185, 129, 0.18) 0%, rgba(13, 19, 31, 0) 70%)",
          }}
        />

        {/* Top Brand Row (High-contrast white on obsidian) */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="inline-flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15 backdrop-blur-sm">
              <img
                src="/logo.png"
                alt="Supashop"
                className="h-6 w-6 rounded-md object-contain"
              />
            </span>
            <span className="text-xl font-semibold tracking-[-0.025em] text-white">
              Supashop
            </span>
          </div>
          <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-400">
            Commerce &amp; Books
          </span>
        </div>

        {/* Center Editorial Statement + Cohesive Cashbook Snapshot */}
        <div className="relative z-10 my-auto py-8 max-w-xl">
          <h2 className="text-3xl xl:text-[40px] font-semibold leading-[1.12] tracking-[-0.03em] text-white">
            Close your daily books in minutes, not spreadsheets.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-slate-300/85 max-w-md">
            Track orders by kg or unit, match bank transfers against statements,
            see which companies are owing, and share BOD &amp; EOD reports in
            one click.
          </p>

          {/* Single Cohesive Operations Preview Card */}
          <div className="mt-10 rounded-2xl bg-[#131B2B]/90 border border-white/[0.08] p-6 shadow-[0_28px_64px_-20px_rgba(0,0,0,0.7)] backdrop-blur-sm">
            <div className="flex items-center justify-between pb-4 border-b border-white/[0.07]">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.12em] text-slate-400">
                  End-of-Day Cashbook
                </p>
                <p className="mt-0.5 text-sm font-medium text-white">
                  Daily Operations Snapshot
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 text-xs font-medium text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Reconciled
              </span>
            </div>

            {/* KPI Strip */}
            <div className="grid grid-cols-3 divide-x divide-white/[0.07] py-5">
              <div className="pr-4">
                <p className="text-[11px] font-medium text-slate-400">
                  Collected Today
                </p>
                <p className="mt-1 text-lg xl:text-xl font-semibold tracking-tight text-white tabular-nums">
                  ₦1,482,500
                </p>
              </div>
              <div className="px-4">
                <p className="text-[11px] font-medium text-slate-400">
                  Stock on Hand
                </p>
                <p className="mt-1 text-lg xl:text-xl font-semibold tracking-tight text-white tabular-nums">
                  342.5 kg
                </p>
              </div>
              <div className="pl-4">
                <p className="text-[11px] font-medium text-slate-400">
                  Companies Owing
                </p>
                <p className="mt-1 text-lg xl:text-xl font-semibold tracking-tight text-amber-300 tabular-nums">
                  4 accounts
                </p>
              </div>
            </div>

            {/* Compact Ledger Rows */}
            <div className="pt-3 border-t border-white/[0.07] divide-y divide-white/[0.05]">
              {SAMPLE_LEDGER.map((row) => (
                <div
                  key={row.company}
                  className="flex items-center justify-between py-2.5 first:pt-1 last:pb-0"
                >
                  <div className="min-w-0 pr-3">
                    <p className="truncate text-sm font-medium text-slate-100">
                      {row.company}
                    </p>
                    <p className="text-xs text-slate-400">{row.detail}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm font-medium text-white tabular-nums">
                      {row.amount}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${row.statusClass}`}
                    >
                      {row.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Capability Strip */}
        <div className="relative z-10 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
          <span>POS &amp; Decimal kg Weights</span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span>Bank Statement Matching</span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span>Company Statements</span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span>BOD &amp; EOD Briefs</span>
        </div>
      </aside>
    </div>
  );
}
