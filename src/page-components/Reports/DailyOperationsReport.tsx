'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  Sun,
  Moon,
  Copy,
  Check,
  Printer,
  Download,
  Loader2,
  AlertTriangle,
  Building2,
  Package,
  Banknote,
  Landmark,
  CreditCard,
  TrendingDown,
  Scale,
} from 'lucide-react';
import { useUser } from '@/context/UserContext';
import { Link } from '@/lib/react-router-compat';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface StockRow {
  id: string;
  name: string;
  category: string;
  unitLabel: string;
  openingStock: number;
  soldToday: number;
  adjustedToday: number;
  closingStock: number;
  unitPrice: number;
  costValue: number;
}

interface CompanyOwing {
  customerId: string | null;
  name: string;
  phone: string | null;
  totalOwed: number;
  unpaidOrdersCount: number;
  oldestUnpaidDays: number;
}

interface DeliveryCompany {
  customerId: string | null;
  name: string;
  phone: string | null;
  ordersCount: number;
  totalBilled: number;
  amountPaid: number;
  balanceOwed: number;
  items: string[];
}

interface DailyBriefResponse {
  shop: { id: string; name: string; address: string | null };
  date: string;
  bod: {
    totalOpeningKg: number;
    totalClosingCostValue: number;
    totalClosingRetailValue: number;
    stockRows: StockRow[];
    lowStockItems: StockRow[];
    companiesOwing: CompanyOwing[];
    totalReceivables: number;
    yesterday: {
      date: string;
      salesTotal: number;
      ordersCount: number;
      tillVariance: number | null;
      closed: boolean;
    };
  };
  eod: {
    ordersCount: number;
    totalSuppliedValue: number;
    totalKgSupplied: number;
    totalUnitsSupplied: number;
    deliveriesByCompany: DeliveryCompany[];
    collections: {
      cashIn: number;
      bankIn: number;
      cardIn: number;
      totalCollected: number;
      debtCollectionsFromPriorDays: number;
    };
    newCreditIssuedToday: number;
    expenses: {
      total: number;
      cashExpenses: number;
      bankExpenses: number;
      items: Array<{ id: string; category: string; amount: number; paymentMethod: string; note: string | null }>;
    };
    spoilageAndAdjustments: Array<{
      id: string;
      productName: string;
      unitLabel: string;
      quantityDelta: number;
      reason: string;
      status: string;
      notes: string | null;
    }>;
    grossProfitToday: number;
    netProfitToday: number;
    tillClose: {
      expectedCash: number;
      countedCash: number | null;
      cashVariance: number | null;
      status: string;
    } | null;
  };
  whatsappBodText: string;
  whatsappEodText: string;
}

const fmt = (n: number) =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n);

const fmtQty = (n: number) => {
  const rounded = Math.round(n * 1000) / 1000;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
};

function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function DailyOperationsReport() {
  const { currentShop } = useUser();
  const [date, setDate] = useState(todayISO);
  const [mode, setMode] = useState<'bod' | 'eod'>(() => (new Date().getHours() < 13 ? 'bod' : 'eod'));
  const [data, setData] = useState<DailyBriefResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('auth_token');
      const shopId = currentShop?.id || localStorage.getItem('current_shop_id') || '';
      const res = await fetch(`/api/reports/daily-brief?date=${date}`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(shopId ? { 'X-Shop-Id': shopId } : {}),
        },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load daily report');
      setData(json);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load daily report');
    } finally {
      setLoading(false);
    }
  }, [date, currentShop?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const copyWhatsAppReport = async () => {
    if (!data) return;
    const text = mode === 'bod' ? data.whatsappBodText : data.whatsappEodText;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success(`${mode.toUpperCase()} report copied — paste directly into WhatsApp!`);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error('Unable to copy to clipboard');
    }
  };

  const exportStockCsv = () => {
    if (!data) return;
    const rows = [
      ['Product', 'Category', 'Unit', 'Opening Stock', 'Supplied Today', 'Adjustments/Spoilage', 'Closing Stock', 'Unit Price (NGN)'],
      ...data.bod.stockRows.map((r) => [
        r.name,
        r.category,
        r.unitLabel,
        String(r.openingStock),
        String(r.soldToday),
        String(r.adjustedToday),
        String(r.closingStock),
        String(r.unitPrice),
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `supashop-${mode}-stock-report-${data.date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Header & Mode Switch */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            {mode === 'bod' ? <Sun className="w-6 h-6 text-amber-500" /> : <Moon className="w-6 h-6 text-indigo-500" />}
            BOD &amp; EOD Daily Reports
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            One-click Beginning-of-Day &amp; End-of-Day executive briefings for stock, company deliveries, debtors, and cash/bank totals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-40 h-9 text-sm" />
          <div className="inline-flex rounded-xl bg-gray-100 dark:bg-gray-900 p-1 border border-gray-200 dark:border-gray-800 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMode('bod')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors ${
                mode === 'bod'
                  ? 'bg-white dark:bg-gray-800 text-amber-700 dark:text-amber-300 shadow-xs'
                  : 'text-gray-500'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Beginning of Day
            </button>
            <button
              type="button"
              onClick={() => setMode('eod')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors ${
                mode === 'eod'
                  ? 'bg-white dark:bg-gray-800 text-indigo-700 dark:text-indigo-300 shadow-xs'
                  : 'text-gray-500'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              End of Day
            </button>
          </div>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3 no-print">
        <div className="text-xs text-gray-500">
          {mode === 'bod'
            ? 'Send this morning brief to management before dispatch begins.'
            : 'Send this evening report after closing your daily cashbook & cold-room count.'}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={copyWhatsAppReport} disabled={!data} className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5">
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied for WhatsApp' : `Copy ${mode.toUpperCase()} for WhatsApp`}
          </Button>
          <Button variant="outline" size="sm" onClick={exportStockCsv} disabled={!data} className="gap-1.5">
            <Download className="w-4 h-4" />
            Stock CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()} disabled={!data} className="gap-1.5">
            <Printer className="w-4 h-4" />
            Print / PDF
          </Button>
        </div>
      </div>

      {loading || !data ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
        </div>
      ) : (
        <div className="space-y-5">
          {/* Print Header */}
          <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 dark:border-gray-800 pb-4 mb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
                  {mode === 'bod' ? 'Beginning of Day (BOD) Report' : 'End of Day (EOD) Report'}
                </p>
                <h2 className="text-xl font-bold text-gray-900 dark:text-white mt-0.5">{data.shop.name}</h2>
                {data.shop.address && <p className="text-xs text-gray-500">{data.shop.address}</p>}
              </div>
              <div className="text-left sm:text-right">
                <p className="text-sm font-semibold text-gray-900 dark:text-white">Report Date: {data.date}</p>
                <p className="text-xs text-gray-500">Generated {new Date().toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })}</p>
              </div>
            </div>

            {mode === 'bod' ? (
              <div className="space-y-6">
                {/* BOD Top KPIs */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <KpiCard icon={<Scale className="w-4 h-4 text-blue-600" />} label="Opening Bulk Weight" value={`${fmtQty(data.bod.totalOpeningKg)} kg`} sub={`${data.bod.stockRows.length} products tracked`} />
                  <KpiCard icon={<Package className="w-4 h-4 text-emerald-600" />} label="Stock Retail Value" value={fmt(data.bod.totalClosingRetailValue)} sub={`Cost: ${fmt(data.bod.totalClosingCostValue)}`} />
                  <KpiCard icon={<Building2 className="w-4 h-4 text-rose-600" />} label="Companies Owing" value={fmt(data.bod.totalReceivables)} sub={`${data.bod.companiesOwing.length} accounts open`} tone="warning" />
                  <KpiCard icon={<AlertTriangle className="w-4 h-4 text-amber-600" />} label="Low Stock Alerts" value={String(data.bod.lowStockItems.length)} sub={`Yesterday: ${fmt(data.bod.yesterday.salesTotal)}`} />
                </div>

                {/* Companies Currently Owing */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                      1. Companies Currently Owing ({data.bod.companiesOwing.length})
                    </h3>
                    <Link href="/dashboard/debtors" className="text-xs font-semibold text-blue-600 hover:underline no-print">
                      Manage Debtors &amp; Statements →
                    </Link>
                  </div>
                  {data.bod.companiesOwing.length === 0 ? (
                    <p className="text-sm text-emerald-600 py-3">All company accounts are settled — ₦0 outstanding.</p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-gray-100 dark:border-gray-800">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs uppercase text-gray-500">
                          <tr>
                            <th className="text-left p-2.5">Company / Client</th>
                            <th className="text-left p-2.5">Phone</th>
                            <th className="text-right p-2.5">Unpaid Invoices</th>
                            <th className="text-right p-2.5">Oldest Age</th>
                            <th className="text-right p-2.5">Total Owing</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.bod.companiesOwing.map((c, idx) => (
                            <tr key={c.customerId || idx} className="border-t border-gray-100 dark:border-gray-800">
                              <td className="p-2.5 font-semibold text-gray-900 dark:text-white">{c.name}</td>
                              <td className="p-2.5 text-xs text-gray-500">{c.phone || '—'}</td>
                              <td className="p-2.5 text-right">{c.unpaidOrdersCount}</td>
                              <td className="p-2.5 text-right text-xs">
                                <span className={`rounded-full px-2 py-0.5 font-semibold ${c.oldestUnpaidDays >= 14 ? 'bg-rose-100 text-rose-700' : 'bg-gray-100 text-gray-700'}`}>
                                  {c.oldestUnpaidDays}d
                                </span>
                              </td>
                              <td className="p-2.5 text-right font-bold text-rose-600">{fmt(c.totalOwed)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Opening Stock Sheet */}
                <div>
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-2">
                    2. Opening Stock Sheet ({data.bod.stockRows.length} items)
                  </h3>
                  <div className="overflow-x-auto rounded-xl border border-gray-100 dark:border-gray-800">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs uppercase text-gray-500">
                        <tr>
                          <th className="text-left p-2.5">Product / Cut</th>
                          <th className="text-left p-2.5">Category</th>
                          <th className="text-right p-2.5">Opening Qty</th>
                          <th className="text-right p-2.5">Price / Unit</th>
                          <th className="text-right p-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.bod.stockRows.map((r) => (
                          <tr key={r.id} className="border-t border-gray-100 dark:border-gray-800">
                            <td className="p-2.5 font-medium text-gray-900 dark:text-white">{r.name}</td>
                            <td className="p-2.5 text-xs text-gray-500">{r.category}</td>
                            <td className="p-2.5 text-right font-bold">
                              {fmtQty(r.openingStock)} {r.unitLabel}
                            </td>
                            <td className="p-2.5 text-right">{fmt(r.unitPrice)} / {r.unitLabel}</td>
                            <td className="p-2.5 text-right text-xs">
                              {r.openingStock <= 10 ? (
                                <span className="rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 font-semibold">Low Stock</span>
                              ) : (
                                <span className="rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 font-medium">Ready</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {/* EOD Top KPIs */}
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                  <KpiCard icon={<Scale className="w-4 h-4 text-blue-600" />} label="Supplied Today" value={fmt(data.eod.totalSuppliedValue)} sub={`${data.eod.ordersCount} orders${data.eod.totalKgSupplied > 0 ? ` · ${fmtQty(data.eod.totalKgSupplied)} kg` : ''}`} />
                  <KpiCard icon={<Banknote className="w-4 h-4 text-emerald-600" />} label="Cash Collected" value={fmt(data.eod.collections.cashIn)} sub="Physical cash in" />
                  <KpiCard icon={<Landmark className="w-4 h-4 text-indigo-600" />} label="Bank Transfers" value={fmt(data.eod.collections.bankIn)} sub="Direct & corporate" />
                  <KpiCard icon={<CreditCard className="w-4 h-4 text-purple-600" />} label="POS / Card" value={fmt(data.eod.collections.cardIn)} sub={`Total In: ${fmt(data.eod.collections.totalCollected)}`} />
                  <KpiCard icon={<TrendingDown className="w-4 h-4 text-rose-600" />} label="Expenses / Net" value={fmt(data.eod.netProfitToday)} sub={`Expenses: ${fmt(data.eod.expenses.total)}`} />
                </div>

                {/* Company Deliveries Today */}
                <div>
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-2">
                    1. Deliveries &amp; Orders by Company ({data.eod.deliveriesByCompany.length})
                  </h3>
                  {data.eod.deliveriesByCompany.length === 0 ? (
                    <p className="text-sm text-gray-500 py-3">No orders recorded on {data.date}.</p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-gray-100 dark:border-gray-800">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs uppercase text-gray-500">
                          <tr>
                            <th className="text-left p-2.5">Company / Client</th>
                            <th className="text-left p-2.5">Items Supplied</th>
                            <th className="text-right p-2.5">Billed</th>
                            <th className="text-right p-2.5">Paid</th>
                            <th className="text-right p-2.5">New Balance</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.eod.deliveriesByCompany.map((d, idx) => (
                            <tr key={d.customerId || idx} className="border-t border-gray-100 dark:border-gray-800">
                              <td className="p-2.5 font-semibold text-gray-900 dark:text-white">{d.name}</td>
                              <td className="p-2.5 text-xs text-gray-600 dark:text-gray-300 max-w-sm">
                                {d.items.join(', ')}
                              </td>
                              <td className="p-2.5 text-right font-medium">{fmt(d.totalBilled)}</td>
                              <td className="p-2.5 text-right text-emerald-600 font-medium">{fmt(d.amountPaid)}</td>
                              <td className="p-2.5 text-right font-bold text-amber-600">
                                {d.balanceOwed > 0 ? fmt(d.balanceOwed) : 'Paid'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Opening vs Sold vs Spoilage vs Closing Stock */}
                <div>
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-2">
                    2. Stock Movement &amp; Closing Balance (Opening → Supplied → Spoilage/Adj → Closing)
                  </h3>
                  <div className="overflow-x-auto rounded-xl border border-gray-100 dark:border-gray-800">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs uppercase text-gray-500">
                        <tr>
                          <th className="text-left p-2.5">Product / Cut</th>
                          <th className="text-right p-2.5">Opening</th>
                          <th className="text-right p-2.5">Supplied</th>
                          <th className="text-right p-2.5">Spoilage / Adj</th>
                          <th className="text-right p-2.5">Closing Stock</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.bod.stockRows.map((r) => (
                          <tr key={r.id} className="border-t border-gray-100 dark:border-gray-800">
                            <td className="p-2.5 font-medium text-gray-900 dark:text-white">{r.name}</td>
                            <td className="p-2.5 text-right text-gray-600">{fmtQty(r.openingStock)} {r.unitLabel}</td>
                            <td className="p-2.5 text-right text-blue-600 font-medium">
                              {r.soldToday > 0 ? `−${fmtQty(r.soldToday)} ${r.unitLabel}` : '0'}
                            </td>
                            <td className="p-2.5 text-right text-amber-600">
                              {r.adjustedToday !== 0 ? `${r.adjustedToday > 0 ? '+' : ''}${fmtQty(r.adjustedToday)} ${r.unitLabel}` : '0'}
                            </td>
                            <td className="p-2.5 text-right font-bold text-gray-900 dark:text-white">
                              {fmtQty(r.closingStock)} {r.unitLabel}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Spoilage / Adjustments detail if any */}
                {data.eod.spoilageAndAdjustments.length > 0 && (
                  <div>
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-2">
                      3. Logged Spoilage, Trimming &amp; Adjustments Today
                    </h3>
                    <div className="space-y-1.5">
                      {data.eod.spoilageAndAdjustments.map((a) => (
                        <div key={a.id} className="flex items-center justify-between rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 px-3 py-2 text-xs">
                          <span>
                            <strong>{a.productName}</strong> — {a.reason}
                            {a.notes ? ` (${a.notes})` : ''}
                          </span>
                          <span className="font-bold text-rose-600">
                            {a.quantityDelta > 0 ? '+' : ''}{fmtQty(a.quantityDelta)} {a.unitLabel} ({a.status})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  tone?: 'warning';
}) {
  return (
    <div
      className={`rounded-xl border p-3.5 ${
        tone === 'warning'
          ? 'border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/20'
          : 'border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30'
      }`}
    >
      <div className="flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-gray-400">
        {icon}
        {label}
      </div>
      <p className="mt-1 text-lg sm:text-xl font-bold text-gray-900 dark:text-white truncate">{value}</p>
      <p className="text-[11px] text-gray-500 mt-0.5 truncate">{sub}</p>
    </div>
  );
}
