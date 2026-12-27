'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  BookOpenCheck,
  Banknote,
  Landmark,
  CreditCard,
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
  Loader2,
  Download,
  Lock,
  History,
  RefreshCw,
  ArrowUpRight,
  ArrowDownRight,
  PackageCheck,
  Scale,
} from 'lucide-react';
import { useUser } from '@/context/UserContext';
import { Link } from '@/lib/react-router-compat';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { DailyReconciliation } from '@/lib/services/dailyReconciliation.service';
import StockAdjustmentModal from '@/components/products/StockAdjustmentModal';

interface CloseHistoryRecord {
  id: string;
  reconciliationDate: string;
  openingFloat: string | number;
  salesTotal: string | number;
  cashReceived: string | number;
  bankReceived: string | number;
  cardReceived: string | number;
  cashExpenses: string | number;
  bankExpenses: string | number;
  expectedCash: string | number;
  countedCash: string | number | null;
  cashVariance: string | number | null;
  notes: string | null;
  status: string;
  closedAt: string | null;
  closedBy?: { id: string; name: string } | null;
}

const fmt = (n: number) =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n);

function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function yesterdayISO() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function DailyCashbook() {
  const { currentShop, loading: userLoading } = useUser();
  const [activeTab, setActiveTab] = useState<'today' | 'history'>('today');
  const [date, setDate] = useState(todayISO);
  const [openingFloat, setOpeningFloat] = useState<string>('');
  const [countedCash, setCountedCash] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [stockCounts, setStockCounts] = useState<Record<string, string>>({});
  const [spoilageOpen, setSpoilageOpen] = useState(false);

  const [report, setReport] = useState<DailyReconciliation | null>(null);
  const [history, setHistory] = useState<CloseHistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingClose, setSavingClose] = useState(false);

  const authHeaders = useCallback(() => {
    const token = localStorage.getItem('auth_token');
    const shopId = currentShop?.id || localStorage.getItem('current_shop_id') || '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(shopId ? { 'X-Shop-Id': shopId } : {}),
    };
  }, [currentShop?.id]);

  const fetchReconciliation = useCallback(
    async (opts?: { includeInputs?: boolean; targetDate?: string; includeHistory?: boolean }) => {
      setLoading(true);
      try {
        const targetDate = opts?.targetDate ?? date;
        const payload: Record<string, any> = {
          date: targetDate,
          includeHistory: Boolean(opts?.includeHistory),
          includeAi: false,
        };

        if (opts?.includeInputs) {
          if (openingFloat !== '') payload.openingFloat = Number(openingFloat);
          if (countedCash !== '') payload.countedCash = Number(countedCash);
          const sc = Object.entries(stockCounts)
            .filter(([, val]) => val !== '' && Number.isFinite(Number(val)))
            .map(([productId, val]) => ({ productId, actualStock: Number(val) }));
          if (sc.length > 0) payload.stockCounts = sc;
        }

        const res = await fetch('/api/ai/reconciliation', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load daily cashbook');

        setReport(data);
        if (Array.isArray(data.history)) {
          setHistory(data.history);
        }

        if (!opts?.includeInputs) {
          if (data.savedClose) {
            setOpeningFloat(String(data.savedClose.openingFloat ?? 0));
            setCountedCash(data.savedClose.countedCash != null ? String(data.savedClose.countedCash) : '');
            setNotes(data.savedClose.notes || '');
          } else {
            setOpeningFloat('');
            setCountedCash('');
            setNotes('');
          }
          setStockCounts({});
        }
      } catch (err: any) {
        toast.error(err?.message || 'Failed to load daily cashbook');
      } finally {
        setLoading(false);
      }
    },
    [authHeaders, date, openingFloat, countedCash, stockCounts]
  );

  const fetchHistory = useCallback(async () => {
    try {
      const res = await fetch('/api/reconciliation/close', { headers: authHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      setHistory(data.records || []);
    } catch {
      // Non-fatal
    }
  }, [authHeaders]);

  const resolvedShopId = currentShop?.id || (typeof window !== 'undefined' ? localStorage.getItem('current_shop_id') || '' : '');

  useEffect(() => {
    if (!resolvedShopId) {
      if (!userLoading) setLoading(false);
      return;
    }
    fetchReconciliation({ includeInputs: false, targetDate: date, includeHistory: true });
  }, [date, resolvedShopId, userLoading]);

  const handleSaveClose = async () => {
    if (countedCash === '') {
      toast.error('Enter the physical cash counted in your till before closing the day');
      return;
    }
    setSavingClose(true);
    try {
      const res = await fetch('/api/reconciliation/close', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          date,
          openingFloat: openingFloat === '' ? 0 : Number(openingFloat),
          countedCash: Number(countedCash),
          notes,
          status: 'closed',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to close cashbook');
      setReport(data.reconciliation);
      toast.success(`Cashbook closed and saved for ${date}`);
      fetchHistory();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save daily close');
    } finally {
      setSavingClose(false);
    }
  };

  const exportCashbookCsv = () => {
    if (!report) return;
    const rows = [
      ['Time', 'Type', 'Direction', 'Channel', 'Counterparty', 'Description', 'Reference', 'Amount (NGN)'],
      ...report.ledger.map((e) => [
        new Date(e.time).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' }),
        e.type,
        e.direction,
        e.paymentMethod,
        e.counterparty,
        e.label,
        e.reference || '',
        e.direction === 'out' ? `-${e.amount}` : `${e.amount}`,
      ]),
    ];
    const csv = rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `supashop-cashbook-${report.date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const liveOpening = openingFloat === '' ? (report?.metrics.openingFloat || 0) : Number(openingFloat) || 0;
  const liveExpectedCash = report ? liveOpening + report.metrics.cashReceived - report.metrics.cashExpenses : 0;
  const liveCounted = countedCash === '' ? undefined : Number(countedCash);
  const liveVariance = liveCounted !== undefined && Number.isFinite(liveCounted) ? liveCounted - liveExpectedCash : undefined;

  const flagIcon = (severity: string) => {
    if (severity === 'danger') return <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />;
    if (severity === 'warning') return <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />;
    if (severity === 'success') return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />;
    return <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />;
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <BookOpenCheck className="w-6 h-6 text-emerald-600" />
            Daily Cashbook &amp; End-of-Day Close
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            Replace your paper receipt book: verify every naira in Cash, Bank Transfer, POS/Card, and Expenses, then sign off the till.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-gray-100 dark:bg-gray-900 p-1 border border-gray-200 dark:border-gray-800 text-xs font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('today')}
              className={`px-3 py-1.5 rounded-md ${activeTab === 'today' ? 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-xs' : 'text-gray-500'}`}
            >
              Daily Cashbook
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 ${activeTab === 'history' ? 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-xs' : 'text-gray-500'}`}
            >
              <History className="w-3.5 h-3.5" />
              Closed Days ({history.length})
            </button>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSpoilageOpen(true)}
            className="gap-1.5 text-xs"
          >
            <Scale className="w-3.5 h-3.5 text-amber-600" />
            Log Spoilage / Adjust Stock
          </Button>
          <Link
            href="/reports/daily"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
          >
            BOD / EOD Report
          </Link>
          <Link
            href="/bank-reconciliation"
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 px-3 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100"
          >
            <Landmark className="w-3.5 h-3.5" />
            Reconcile Bank Statement
          </Link>
        </div>
      </div>

      {activeTab === 'history' ? (
        <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden">
          {history.length === 0 ? (
            <div className="py-16 text-center text-sm text-gray-500">
              No daily closes saved yet. Complete your first cashbook close to start building your audit trail.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 dark:bg-gray-800/60 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="text-left p-3">Date</th>
                    <th className="text-right p-3">Cash In</th>
                    <th className="text-right p-3">Bank + Card</th>
                    <th className="text-right p-3">Cash Exp</th>
                    <th className="text-right p-3">Expected Till</th>
                    <th className="text-right p-3">Counted</th>
                    <th className="text-right p-3">Variance</th>
                    <th className="text-left p-3">Closed By</th>
                    <th className="p-3" />
                  </tr>
                </thead>
                <tbody>
                  {history.map((rec) => {
                    const variance = rec.cashVariance != null ? Number(rec.cashVariance) : null;
                    return (
                      <tr key={rec.id} className="border-t border-gray-100 dark:border-gray-800 hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                        <td className="p-3 font-semibold text-gray-900 dark:text-white whitespace-nowrap">
                          {rec.reconciliationDate}
                        </td>
                        <td className="p-3 text-right">{fmt(Number(rec.cashReceived))}</td>
                        <td className="p-3 text-right">{fmt(Number(rec.bankReceived) + Number(rec.cardReceived))}</td>
                        <td className="p-3 text-right text-rose-600">{fmt(Number(rec.cashExpenses))}</td>
                        <td className="p-3 text-right font-medium">{fmt(Number(rec.expectedCash))}</td>
                        <td className="p-3 text-right font-medium">
                          {rec.countedCash != null ? fmt(Number(rec.countedCash)) : '—'}
                        </td>
                        <td className="p-3 text-right font-bold">
                          {variance == null ? (
                            '—'
                          ) : Math.abs(variance) < 1 ? (
                            <span className="text-emerald-600">Balanced</span>
                          ) : (
                            <span className={variance < 0 ? 'text-rose-600' : 'text-amber-600'}>
                              {variance > 0 ? `+${fmt(variance)}` : fmt(variance)}
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-xs text-gray-500">
                          {rec.closedBy?.name || '—'}
                        </td>
                        <td className="p-3 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => {
                              setDate(rec.reconciliationDate);
                              setActiveTab('today');
                            }}
                          >
                            Open
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Date Selector Strip */}
          <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-44 h-9 text-sm"
              />
              <Button variant={date === todayISO() ? 'default' : 'outline'} size="sm" onClick={() => setDate(todayISO())}>
                Today
              </Button>
              <Button variant={date === yesterdayISO() ? 'default' : 'outline'} size="sm" onClick={() => setDate(yesterdayISO())}>
                Yesterday
              </Button>
              {report?.savedClose?.status === 'closed' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-900/40 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <Lock className="w-3 h-3" />
                  Closed by {report.savedClose.closedByName || 'Staff'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => fetchReconciliation({ includeInputs: true })}
                disabled={loading}
                className="gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Recalculate
              </Button>
              <Button variant="outline" size="sm" onClick={exportCashbookCsv} disabled={!report} className="gap-1.5">
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </Button>
            </div>
          </div>

          {loading || !report ? (
            <div className="py-16 flex justify-center">
              <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
            </div>
          ) : (
            <>
              {/* Channel KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    <Banknote className="w-4 h-4" />
                    Cash Received
                  </div>
                  <p className="mt-1 text-xl font-bold text-gray-900 dark:text-white">
                    {fmt(report.metrics.cashReceived)}
                  </p>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Sales + debt payments
                  </p>
                </div>

                <div className="rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/50 dark:bg-blue-950/20 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-300">
                    <Landmark className="w-4 h-4" />
                    Bank Transfers
                  </div>
                  <p className="mt-1 text-xl font-bold text-gray-900 dark:text-white">
                    {fmt(report.metrics.bankReceived)}
                  </p>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    {report.metrics.bankProofsMissing > 0
                      ? `${report.metrics.bankProofsMissing} missing proof`
                      : 'All proofs attached'}
                  </p>
                </div>

                <div className="rounded-xl border border-purple-200 dark:border-purple-900/50 bg-purple-50/50 dark:bg-purple-950/20 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-purple-700 dark:text-purple-300">
                    <CreditCard className="w-4 h-4" />
                    POS / Card
                  </div>
                  <p className="mt-1 text-xl font-bold text-gray-900 dark:text-white">
                    {fmt(report.metrics.cardReceived)}
                  </p>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Terminal settlements
                  </p>
                </div>

                <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                    <TrendingDown className="w-4 h-4" />
                    Expenses Paid
                  </div>
                  <p className="mt-1 text-xl font-bold text-gray-900 dark:text-white">
                    {fmt(report.metrics.expenseTotal)}
                  </p>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Cash: {fmt(report.metrics.cashExpenses)} · Bank: {fmt(report.metrics.bankExpenses + report.metrics.cardExpenses)}
                  </p>
                </div>

                <div className="col-span-2 lg:col-span-1 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3.5">
                  <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    Total Sales Value
                  </div>
                  <p className="mt-1 text-xl font-bold text-gray-900 dark:text-white">
                    {fmt(report.metrics.salesTotal)}
                  </p>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    {report.metrics.salesCount} orders · Unpaid: {fmt(report.metrics.outstandingBalance)}
                  </p>
                </div>
              </div>

              {/* Till Count + AI Summary Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Cash Till Reconciliation Form */}
                <div className="lg:col-span-6 rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 space-y-4">
                  <div>
                    <h2 className="text-base font-bold text-gray-900 dark:text-white">
                      1. Cash Drawer / Till Close
                    </h2>
                    <p className="text-xs text-gray-500">
                      Enter your morning opening float and evening physical cash count.
                    </p>
                  </div>

                  <div className="rounded-xl bg-gray-50 dark:bg-gray-800/50 p-3.5 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-600 dark:text-gray-400">Opening Cash Float</span>
                      <span className="font-semibold">{fmt(liveOpening)}</span>
                    </div>
                    <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                      <span>+ Cash Sales &amp; Debt Collections</span>
                      <span className="font-semibold">+{fmt(report.metrics.cashReceived)}</span>
                    </div>
                    <div className="flex justify-between text-rose-600 dark:text-rose-400">
                      <span>− Cash Expenses Paid from Till</span>
                      <span className="font-semibold">−{fmt(report.metrics.cashExpenses)}</span>
                    </div>
                    <div className="flex justify-between border-t border-gray-200 dark:border-gray-700 pt-2 text-base font-bold text-gray-900 dark:text-white">
                      <span>Expected Cash in Till</span>
                      <span>{fmt(liveExpectedCash)}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                        Opening Float (₦)
                      </label>
                      <Input
                        type="number"
                        min={0}
                        value={openingFloat}
                        onChange={(e) => setOpeningFloat(e.target.value)}
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                        Physical Cash Counted (₦)
                      </label>
                      <Input
                        type="number"
                        min={0}
                        value={countedCash}
                        onChange={(e) => setCountedCash(e.target.value)}
                        placeholder={`Expected ${Math.round(liveExpectedCash)}`}
                      />
                    </div>
                  </div>

                  {liveVariance !== undefined && (
                    <div
                      className={`rounded-xl p-3.5 flex items-center justify-between text-sm font-semibold ${
                        Math.abs(liveVariance) < 1
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-900'
                          : liveVariance < 0
                          ? 'bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-900'
                          : 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-900'
                      }`}
                    >
                      <span>
                        {Math.abs(liveVariance) < 1
                          ? 'Till Balanced Perfectly'
                          : liveVariance < 0
                          ? 'Cash Shortage'
                          : 'Cash Overage'}
                      </span>
                      <span>
                        {Math.abs(liveVariance) < 1
                          ? '₦0'
                          : `${liveVariance > 0 ? '+' : ''}${fmt(liveVariance)}`}
                      </span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Close Notes (optional — explain any variance or bank deposit)
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="e.g. Deposited ₦150,000 cash into GTBank at 5pm"
                      className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      onClick={handleSaveClose}
                      disabled={savingClose}
                      className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                    >
                      {savingClose ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <Lock className="w-4 h-4 mr-1.5" />}
                      {savingClose ? 'Saving Close...' : 'Save & Close Day'}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => fetchReconciliation({ includeInputs: true })}
                      disabled={loading}
                    >
                      Run AI Check
                    </Button>
                  </div>
                </div>

                {/* AI Analyst Findings & Flags */}
                <div className="lg:col-span-6 rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 space-y-4">
                  <div>
                    <h2 className="text-base font-bold text-gray-900 dark:text-white">
                      2. Automated Analyst Review
                    </h2>
                    <p className="text-xs text-gray-500">
                      Data-verified findings for {report.date}
                    </p>
                  </div>

                  <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/50 p-3.5 text-sm text-gray-800 dark:text-gray-200">
                    {report.aiSummary}
                  </div>

                  <div className="space-y-2">
                    {report.flags.map((flag, i) => (
                      <div
                        key={i}
                        className="flex items-start gap-2.5 rounded-lg border border-gray-100 dark:border-gray-800 p-2.5 text-xs"
                      >
                        {flagIcon(flag.severity)}
                        <div>
                          <p className="font-semibold text-gray-900 dark:text-white">{flag.title}</p>
                          <p className="text-gray-600 dark:text-gray-400 mt-0.5">{flag.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Chronological Cashbook Ledger */}
              <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-gray-900 dark:text-white">
                      3. Daily Cashbook Ledger ({report.ledger.length} entries)
                    </h2>
                    <p className="text-xs text-gray-500">
                      Every inflow and outflow recorded on {report.date} in chronological order.
                    </p>
                  </div>
                </div>

                {report.ledger.length === 0 ? (
                  <div className="py-10 text-center text-sm text-gray-500">
                    No sales, debt payments, or expenses recorded on {report.date}.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs uppercase text-gray-500">
                        <tr>
                          <th className="text-left p-3">Time</th>
                          <th className="text-left p-3">Entry</th>
                          <th className="text-left p-3">Customer / Staff</th>
                          <th className="text-left p-3">Channel</th>
                          <th className="text-left p-3">Reference</th>
                          <th className="text-right p-3">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.ledger.map((entry) => (
                          <tr key={entry.id} className="border-t border-gray-100 dark:border-gray-800 hover:bg-gray-50/70 dark:hover:bg-gray-800/30">
                            <td className="p-3 text-xs text-gray-500 whitespace-nowrap">
                              {new Date(entry.time).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })}
                            </td>
                            <td className="p-3 font-medium text-gray-900 dark:text-white">
                              <span className="inline-flex items-center gap-1.5">
                                {entry.direction === 'in' ? (
                                  <ArrowDownRight className="w-4 h-4 text-emerald-500" />
                                ) : (
                                  <ArrowUpRight className="w-4 h-4 text-rose-500" />
                                )}
                                {entry.orderId ? (
                                  <Link href={`/sales/${entry.orderId}`} className="hover:underline text-blue-600 dark:text-blue-400">
                                    {entry.label}
                                  </Link>
                                ) : (
                                  entry.label
                                )}
                              </span>
                            </td>
                            <td className="p-3 text-gray-600 dark:text-gray-300">{entry.counterparty}</td>
                            <td className="p-3">
                              <span className="rounded-full bg-gray-100 dark:bg-gray-800 px-2 py-0.5 text-xs font-medium">
                                {entry.paymentMethod.replace('_', ' ')}
                              </span>
                            </td>
                            <td className="p-3 text-xs text-gray-500 max-w-[200px] truncate">
                              {entry.reference || '—'}
                            </td>
                            <td
                              className={`p-3 text-right font-bold whitespace-nowrap ${
                                entry.direction === 'in'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {entry.direction === 'in' ? '+' : '−'}
                              {fmt(entry.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Optional Shelf Stock Spot-Check */}
              {report.inventoryChecks.length > 0 && (
                <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                        <PackageCheck className="w-5 h-5 text-blue-600" />
                        4. Fast-Moving / Low-Stock Spot Check (Optional)
                      </h2>
                      <p className="text-xs text-gray-500">
                        Enter physical shelf counts for key items to catch unrecorded sales or shrinkage immediately.
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => fetchReconciliation({ includeInputs: true })}
                    >
                      Verify Stock Counts
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {report.inventoryChecks.map((chk) => (
                      <div
                        key={chk.productId}
                        className="rounded-xl border border-gray-100 dark:border-gray-800 p-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{chk.name}</p>
                          <p className="text-xs text-gray-500">
                            System: <strong>{chk.systemStock}</strong> · Sold today: {chk.todaySold}
                          </p>
                          {chk.variance !== undefined && chk.variance !== 0 && (
                            <p className={`text-xs font-semibold ${chk.variance < 0 ? 'text-rose-600' : 'text-amber-600'}`}>
                              Variance: {chk.variance > 0 ? `+${chk.variance}` : chk.variance}
                            </p>
                          )}
                        </div>
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          value={stockCounts[chk.productId] ?? (chk.actualStock !== undefined ? String(chk.actualStock) : '')}
                          onChange={(e) =>
                            setStockCounts((prev) => ({ ...prev, [chk.productId]: e.target.value }))
                          }
                          placeholder="Actual"
                          className="w-20 h-8 text-xs text-right"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}

      {spoilageOpen && (
        <StockAdjustmentModal
          onClose={() => setSpoilageOpen(false)}
          onSuccess={() => fetchReconciliation({ includeInputs: true })}
        />
      )}
    </div>
  );
}
