'use client';

import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import type { ApexOptions } from 'apexcharts';
import PageBreadcrumb from '@/components/common/PageBreadCrumb';
import PageMeta from '@/components/common/PageMeta';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useUser } from '@/context/UserContext';
import { Link } from '@/lib/react-router-compat';
import {
  Printer,
  Download,
  Loader2,
  TrendingUp,
  TrendingDown,
  Banknote,
  Landmark,
  CreditCard,
  AlertTriangle,
  BarChart3,
  Users,
  Package,
  Receipt,
} from 'lucide-react';
import toast from 'react-hot-toast';

const Chart = dynamic(() => import('react-apexcharts'), { ssr: false });

interface FinancialReportData {
  shop: { name: string; address: string };
  period: { from: string; to: string };
  pnl: {
    grossSalesBeforeDiscounts: number;
    discounts: number;
    billedSales: number;
    returnsRefunded: number;
    netSales: number;
    cogs: number;
    grossProfit: number;
    grossMarginPct: number;
    operatingExpenses: number;
    netProfit: number;
    netMarginPct: number;
    ordersCount: number;
    averageOrderValue: number;
    unpaidNewCredit: number;
    missingCostItems: number;
  };
  cashflow: {
    cashIn: number;
    bankIn: number;
    cardIn: number;
    totalCashIn: number;
    cashExpenses: number;
    bankExpenses: number;
    cardExpenses: number;
    totalExpenses: number;
    supplierPaymentsOut: number;
    netCashFlow: number;
  };
  expensesByCategory: Array<{ category: string; amount: number }>;
  dailySeries: Array<{ date: string; sales: number; cashIn: number; expenses: number }>;
  productPerformance: Array<{
    id: string;
    name: string;
    category: string;
    units: number;
    revenue: number;
    cogs: number;
    profit: number;
    marginPct: number;
    missingCost: boolean;
  }>;
  categoryPerformance: Array<{ category: string; units: number; revenue: number; profit: number; marginPct: number }>;
  staffPerformance: Array<{ staffId: string; name: string; orders: number; revenue: number; discounts: number; averageOrderValue: number }>;
  debtorAging: { current0to7: number; days8to14: number; days15to30: number; over30: number; total: number };
  sales: Array<{
    id: string;
    orderId: string;
    createdAt: string;
    customerName: string;
    staffName: string;
    paymentMethod: string;
    paymentStatus: string;
    isOnlineOrder: boolean;
    totalAmount: number;
    amountPaid: number;
    outstandingBalance: number;
    cogs: number;
    grossProfit: number;
  }>;
}

const fmt = (n: number) =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n);

const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function SalesReport() {
  const { currentShop } = useUser();
  const [startDate, setStartDate] = useState(() => {
    const now = new Date();
    return isoDate(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [endDate, setEndDate] = useState(() => {
    const now = new Date();
    return isoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  });
  const [activeTab, setActiveTab] = useState<'pnl' | 'products' | 'staff' | 'ledger'>('pnl');
  const [data, setData] = useState<FinancialReportData | null>(null);
  const [loading, setLoading] = useState(true);

  const applyPreset = (preset: 'today' | '7d' | 'month' | 'lastMonth' | 'year') => {
    const now = new Date();
    if (preset === 'today') {
      const t = isoDate(now);
      setStartDate(t);
      setEndDate(t);
    } else if (preset === '7d') {
      const s = new Date(now);
      s.setDate(s.getDate() - 6);
      setStartDate(isoDate(s));
      setEndDate(isoDate(now));
    } else if (preset === 'month') {
      setStartDate(isoDate(new Date(now.getFullYear(), now.getMonth(), 1)));
      setEndDate(isoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)));
    } else if (preset === 'lastMonth') {
      setStartDate(isoDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)));
      setEndDate(isoDate(new Date(now.getFullYear(), now.getMonth(), 0)));
    } else if (preset === 'year') {
      setStartDate(isoDate(new Date(now.getFullYear(), 0, 1)));
      setEndDate(isoDate(new Date(now.getFullYear(), 11, 31)));
    }
  };

  const fetchReport = useCallback(async () => {
    if (!startDate || !endDate) return;
    setLoading(true);
    try {
      const token = localStorage.getItem('auth_token');
      const shopId = currentShop?.id || localStorage.getItem('current_shop_id') || '';
      const res = await fetch(`/api/reports/financial?from=${startDate}&to=${endDate}`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(shopId ? { 'X-Shop-Id': shopId } : {}),
        },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load financial report');
      setData(json);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load financial report');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, currentShop?.id]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const exportCsv = (type: 'pnl' | 'sales') => {
    if (!data) return;
    let rows: string[][] = [];
    let filename = '';

    if (type === 'pnl') {
      filename = `supashop-pnl-${data.period.from}-to-${data.period.to}.csv`;
      rows = [
        ['Line Item', 'Amount (NGN)'],
        ['Gross Sales (Before Discounts)', String(data.pnl.grossSalesBeforeDiscounts)],
        ['Less: Discounts Given', String(-data.pnl.discounts)],
        ['Billed Sales', String(data.pnl.billedSales)],
        ['Less: Approved Returns', String(-data.pnl.returnsRefunded)],
        ['Net Sales Revenue', String(data.pnl.netSales)],
        ['Less: Cost of Goods Sold (COGS)', String(-data.pnl.cogs)],
        ['Gross Profit', String(data.pnl.grossProfit)],
        ['Less: Operating Expenses', String(-data.pnl.operatingExpenses)],
        ...data.expensesByCategory.map((c) => [`  - ${c.category}`, String(-c.amount)]),
        ['NET PROFIT', String(data.pnl.netProfit)],
        ['', ''],
        ['CASH FLOW SUMMARY', ''],
        ['Cash Collected', String(data.cashflow.cashIn)],
        ['Bank Transfers Collected', String(data.cashflow.bankIn)],
        ['POS / Card Collected', String(data.cashflow.cardIn)],
        ['Total Money In', String(data.cashflow.totalCashIn)],
        ['Total Expenses Paid', String(-data.cashflow.totalExpenses)],
        ['Supplier PO Payments', String(-data.cashflow.supplierPaymentsOut)],
        ['Net Cash Flow', String(data.cashflow.netCashFlow)],
      ];
    } else {
      filename = `supashop-sales-ledger-${data.period.from}-to-${data.period.to}.csv`;
      rows = [
        ['Order ID', 'Date', 'Customer', 'Staff', 'Channel', 'Status', 'Total', 'Paid', 'Outstanding', 'COGS', 'Gross Profit'],
        ...data.sales.map((s) => [
          s.orderId,
          new Date(s.createdAt).toLocaleString('en-NG'),
          s.customerName,
          s.staffName,
          s.paymentMethod,
          s.paymentStatus,
          String(s.totalAmount),
          String(s.amountPaid),
          String(s.outstandingBalance),
          String(s.cogs),
          String(s.grossProfit),
        ]),
      ];
    }

    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const chartOptions: ApexOptions = {
    chart: { type: 'area', height: 240, toolbar: { show: false }, fontFamily: 'Outfit, sans-serif' },
    colors: ['#2563EB', '#EF4444'],
    dataLabels: { enabled: false },
    stroke: { curve: 'smooth', width: 2 },
    fill: { type: 'gradient', gradient: { opacityFrom: 0.3, opacityTo: 0.03 } },
    xaxis: {
      categories: (data?.dailySeries || []).map((d) => d.date.slice(5)),
      labels: { style: { fontSize: '10px' } },
    },
    yaxis: {
      labels: {
        style: { fontSize: '10px' },
        formatter: (v: number) => (v >= 1000 ? `₦${Math.round(v / 1000)}k` : `₦${Math.round(v)}`),
      },
    },
    tooltip: {
      y: { formatter: (v: number) => fmt(v) },
    },
  };

  const chartSeries = [
    { name: 'Cash Collected', data: (data?.dailySeries || []).map((d) => Math.round(d.cashIn)) },
    { name: 'Expenses', data: (data?.dailySeries || []).map((d) => Math.round(d.expenses)) },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <PageMeta title="Financial Reports & P&L | Supashop" description="Profit & Loss, Cashflow, Product Margins, and Analyst Exports" />
      <div className="no-print">
        <PageBreadcrumb pageTitle="Financial Reports & P&L" />
      </div>

      {/* Date Range & Export Bar */}
      <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: '7d', label: 'Last 7 Days' },
                { id: 'month', label: 'This Month' },
                { id: 'lastMonth', label: 'Last Month' },
                { id: 'year', label: 'This Year' },
              ] as const
            ).map((p) => (
              <Button key={p.id} variant="outline" size="sm" onClick={() => applyPreset(p.id)} className="h-8 text-xs">
                {p.label}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => exportCsv('pnl')} disabled={!data} className="gap-1.5 h-8 text-xs">
              <Download className="w-3.5 h-3.5" />
              Export P&amp;L CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => exportCsv('sales')} disabled={!data} className="gap-1.5 h-8 text-xs">
              <Download className="w-3.5 h-3.5" />
              Export Ledger CSV
            </Button>
            <Button size="sm" onClick={() => window.print()} disabled={!data} className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5 h-8 text-xs">
              <Printer className="w-3.5 h-3.5" />
              Print Report
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">From Date</label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-9 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">To Date</label>
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="h-9 text-sm" />
          </div>
          <Button onClick={fetchReport} disabled={loading} className="h-9 bg-gray-900 dark:bg-white/10 text-white">
            {loading ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : null}
            Update Report
          </Button>
        </div>
      </div>

      {loading || !data ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
        </div>
      ) : (
        <>
          {/* Missing cost price warning */}
          {data.pnl.missingCostItems > 0 && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-300 no-print">
              <span className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {data.pnl.missingCostItems} sold line item{data.pnl.missingCostItems === 1 ? '' : 's'} had ₦0 cost price — add cost prices on Products for 100% accurate profit margins.
              </span>
              <Link href="/products" className="font-semibold underline">
                Review Products →
              </Link>
            </div>
          )}

          {/* Top Executive KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4">
              <p className="text-xs text-gray-500">Net Sales Revenue</p>
              <p className="mt-1 text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">{fmt(data.pnl.netSales)}</p>
              <p className="text-xs text-gray-500 mt-1">
                {data.pnl.ordersCount} orders · Avg {fmt(data.pnl.averageOrderValue)}
              </p>
            </div>
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4">
              <p className="text-xs text-gray-500">Gross Profit (after COGS)</p>
              <p className="mt-1 text-xl sm:text-2xl font-bold text-blue-600 dark:text-blue-400">{fmt(data.pnl.grossProfit)}</p>
              <p className="text-xs text-gray-500 mt-1">
                Gross margin: <strong>{data.pnl.grossMarginPct.toFixed(1)}%</strong>
              </p>
            </div>
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4">
              <p className="text-xs text-gray-500">Operating Expenses</p>
              <p className="mt-1 text-xl sm:text-2xl font-bold text-rose-600 dark:text-rose-400">{fmt(data.pnl.operatingExpenses)}</p>
              <p className="text-xs text-gray-500 mt-1">
                Across {data.expensesByCategory.length} categories
              </p>
            </div>
            <div className={`rounded-xl border p-4 ${data.pnl.netProfit >= 0 ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/50 dark:bg-emerald-950/20' : 'border-rose-200 bg-rose-50/50 dark:border-rose-900/50 dark:bg-rose-950/20'}`}>
              <p className="text-xs text-gray-600 dark:text-gray-300 font-medium flex items-center gap-1">
                {data.pnl.netProfit >= 0 ? <TrendingUp className="w-3.5 h-3.5 text-emerald-600" /> : <TrendingDown className="w-3.5 h-3.5 text-rose-600" />}
                True Net Profit
              </p>
              <p className={`mt-1 text-xl sm:text-2xl font-bold ${data.pnl.netProfit >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>
                {fmt(data.pnl.netProfit)}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Net margin: <strong>{data.pnl.netMarginPct.toFixed(1)}%</strong>
              </p>
            </div>
          </div>

          {/* Section Tabs */}
          <div className="inline-flex flex-wrap gap-1 rounded-xl bg-gray-100 dark:bg-gray-900 p-1 border border-gray-200 dark:border-gray-800 text-xs font-medium no-print">
            {(
              [
                { id: 'pnl', label: 'P&L & Cashflow', icon: BarChart3 },
                { id: 'products', label: `Products & Margins (${data.productPerformance.length})`, icon: Package },
                { id: 'staff', label: `Staff Performance (${data.staffPerformance.length})`, icon: Users },
                { id: 'ledger', label: `Sales Ledger (${data.sales.length})`, icon: Receipt },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors ${
                  activeTab === id
                    ? 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-xs'
                    : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>

          {activeTab === 'pnl' && (
            <div className="space-y-5">
              {/* P&L Statement + Cash Flow Side-by-Side */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-6 rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5">
                  <h2 className="text-base font-bold text-gray-900 dark:text-white mb-1">
                    Profit &amp; Loss Statement
                  </h2>
                  <p className="text-xs text-gray-500 mb-4">
                    {data.shop.name} · {data.period.from} to {data.period.to}
                  </p>
                  <div className="space-y-2 text-sm">
                    <Row label="Gross Sales (Before Discounts)" value={fmt(data.pnl.grossSalesBeforeDiscounts)} />
                    <Row label="Less: Discounts Allowed" value={`− ${fmt(data.pnl.discounts)}`} muted />
                    <Row label="Less: Approved Customer Returns" value={`− ${fmt(data.pnl.returnsRefunded)}`} muted />
                    <Row label="Net Sales Revenue" value={fmt(data.pnl.netSales)} bold divider />
                    <Row label="Less: Cost of Goods Sold (COGS)" value={`− ${fmt(data.pnl.cogs)}`} tone="danger" />
                    <Row
                      label={`Gross Profit (${data.pnl.grossMarginPct.toFixed(1)}%)`}
                      value={fmt(data.pnl.grossProfit)}
                      bold
                      divider
                    />
                    <div className="pt-1">
                      <p className="text-xs uppercase font-semibold text-gray-400 mb-1.5">Operating Expenses</p>
                      {data.expensesByCategory.length === 0 ? (
                        <p className="text-xs text-gray-400 pl-2">No expenses recorded in this period</p>
                      ) : (
                        <div className="space-y-1 pl-2">
                          {data.expensesByCategory.map((e) => (
                            <Row key={e.category} label={e.category} value={`− ${fmt(e.amount)}`} muted />
                          ))}
                        </div>
                      )}
                    </div>
                    <Row label="Total Operating Expenses" value={`− ${fmt(data.pnl.operatingExpenses)}`} tone="danger" divider />
                    <div className="pt-2 border-t-2 border-gray-900 dark:border-white flex justify-between text-base font-bold">
                      <span>Net Profit / (Loss)</span>
                      <span className={data.pnl.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                        {fmt(data.pnl.netProfit)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Cash Flow & Debtor Aging */}
                <div className="lg:col-span-6 space-y-5">
                  <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5">
                    <h2 className="text-base font-bold text-gray-900 dark:text-white mb-1">
                      Cash Flow by Channel
                    </h2>
                    <p className="text-xs text-gray-500 mb-4">
                      Actual money received and spent during this period
                    </p>
                    <div className="grid grid-cols-3 gap-2.5 mb-4">
                      <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 p-3">
                        <div className="flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                          <Banknote className="w-3.5 h-3.5" />
                          Cash In
                        </div>
                        <p className="mt-1 font-bold text-sm sm:text-base">{fmt(data.cashflow.cashIn)}</p>
                      </div>
                      <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/30 p-3">
                        <div className="flex items-center gap-1 text-xs text-blue-700 dark:text-blue-300 font-medium">
                          <Landmark className="w-3.5 h-3.5" />
                          Bank In
                        </div>
                        <p className="mt-1 font-bold text-sm sm:text-base">{fmt(data.cashflow.bankIn)}</p>
                      </div>
                      <div className="rounded-xl bg-purple-50/70 dark:bg-purple-950/30 p-3">
                        <div className="flex items-center gap-1 text-xs text-purple-700 dark:text-purple-300 font-medium">
                          <CreditCard className="w-3.5 h-3.5" />
                          Card In
                        </div>
                        <p className="mt-1 font-bold text-sm sm:text-base">{fmt(data.cashflow.cardIn)}</p>
                      </div>
                    </div>

                    <div className="space-y-2 text-sm">
                      <Row label="Total Cash & Bank Inflows" value={fmt(data.cashflow.totalCashIn)} bold />
                      <Row label="Less: Cash & Bank Expenses" value={`− ${fmt(data.cashflow.totalExpenses)}`} tone="danger" />
                      <Row label="Less: Supplier PO Payments & Transport" value={`− ${fmt(data.cashflow.supplierPaymentsOut)}`} tone="danger" />
                      <Row
                        label="Net Cash Flow"
                        value={fmt(data.cashflow.netCashFlow)}
                        bold
                        divider
                        tone={data.cashflow.netCashFlow >= 0 ? 'success' : 'danger'}
                      />
                    </div>
                  </div>

                  {/* Debtor Aging */}
                  <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5">
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="text-base font-bold text-gray-900 dark:text-white">
                        Receivables / Debtor Aging
                      </h2>
                      <Link href="/dashboard/debtors" className="text-xs font-semibold text-blue-600 hover:underline">
                        Collect Debts →
                      </Link>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                      <div className="rounded-lg bg-gray-50 dark:bg-gray-800/50 p-2.5">
                        <p className="text-[11px] text-gray-500">0–7 days</p>
                        <p className="font-bold text-sm mt-0.5">{fmt(data.debtorAging.current0to7)}</p>
                      </div>
                      <div className="rounded-lg bg-yellow-50 dark:bg-yellow-950/30 p-2.5">
                        <p className="text-[11px] text-yellow-700 dark:text-yellow-300">8–14 days</p>
                        <p className="font-bold text-sm mt-0.5">{fmt(data.debtorAging.days8to14)}</p>
                      </div>
                      <div className="rounded-lg bg-orange-50 dark:bg-orange-950/30 p-2.5">
                        <p className="text-[11px] text-orange-700 dark:text-orange-300">15–30 days</p>
                        <p className="font-bold text-sm mt-0.5">{fmt(data.debtorAging.days15to30)}</p>
                      </div>
                      <div className="rounded-lg bg-rose-50 dark:bg-rose-950/30 p-2.5">
                        <p className="text-[11px] text-rose-700 dark:text-rose-300">30+ days</p>
                        <p className="font-bold text-sm mt-0.5">{fmt(data.debtorAging.over30)}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Daily Trend Chart */}
              {data.dailySeries.length > 0 && (
                <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 no-print">
                  <h2 className="text-base font-bold text-gray-900 dark:text-white mb-1">
                    Daily Cash Collected vs. Expenses
                  </h2>
                  <p className="text-xs text-gray-500 mb-3">Spot peak revenue days and unusual outflow spikes instantly</p>
                  <Chart options={chartOptions} series={chartSeries} type="area" height={240} />
                </div>
              )}
            </div>
          )}

          {activeTab === 'products' && (
            <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="text-left p-3">Product</th>
                      <th className="text-left p-3">Category</th>
                      <th className="text-right p-3">Units Sold</th>
                      <th className="text-right p-3">Revenue</th>
                      <th className="text-right p-3">COGS</th>
                      <th className="text-right p-3">Gross Profit</th>
                      <th className="text-right p-3">Margin %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.productPerformance.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-gray-500">No product sales in this period.</td>
                      </tr>
                    ) : (
                      data.productPerformance.map((p) => (
                        <tr key={p.id} className="border-t border-gray-100 dark:border-gray-800">
                          <td className="p-3 font-medium text-gray-900 dark:text-white">
                            {p.name}
                            {p.missingCost && (
                              <span className="ml-2 text-[10px] rounded bg-amber-100 text-amber-800 px-1.5 py-0.5">
                                Cost missing
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-gray-500">{p.category}</td>
                          <td className="p-3 text-right">{p.units}</td>
                          <td className="p-3 text-right font-medium">{fmt(p.revenue)}</td>
                          <td className="p-3 text-right text-gray-500">{fmt(p.cogs)}</td>
                          <td className="p-3 text-right font-bold text-emerald-600">{fmt(p.profit)}</td>
                          <td className="p-3 text-right font-semibold">{p.marginPct.toFixed(1)}%</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'staff' && (
            <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="text-left p-3">Staff Member</th>
                      <th className="text-right p-3">Orders</th>
                      <th className="text-right p-3">Total Revenue</th>
                      <th className="text-right p-3">Avg Order Value</th>
                      <th className="text-right p-3">Discounts Given</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.staffPerformance.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-gray-500">No staff sales in this period.</td>
                      </tr>
                    ) : (
                      data.staffPerformance.map((s) => (
                        <tr key={s.staffId} className="border-t border-gray-100 dark:border-gray-800">
                          <td className="p-3 font-semibold text-gray-900 dark:text-white">{s.name}</td>
                          <td className="p-3 text-right">{s.orders}</td>
                          <td className="p-3 text-right font-bold text-blue-600">{fmt(s.revenue)}</td>
                          <td className="p-3 text-right">{fmt(s.averageOrderValue)}</td>
                          <td className="p-3 text-right text-amber-600">{fmt(s.discounts)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'ledger' && (
            <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="text-left p-3">Order</th>
                      <th className="text-left p-3">Date</th>
                      <th className="text-left p-3">Customer</th>
                      <th className="text-left p-3">Channel</th>
                      <th className="text-right p-3">Total</th>
                      <th className="text-right p-3">Paid</th>
                      <th className="text-right p-3">Profit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.sales.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-gray-500">No sales in this period.</td>
                      </tr>
                    ) : (
                      data.sales.map((s) => (
                        <tr key={s.id} className="border-t border-gray-100 dark:border-gray-800">
                          <td className="p-3 font-semibold">
                            <Link href={`/sales/${s.orderId}`} className="text-blue-600 hover:underline">
                              #{s.orderId}
                            </Link>
                          </td>
                          <td className="p-3 text-xs text-gray-500 whitespace-nowrap">
                            {new Date(s.createdAt).toLocaleDateString('en-NG', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td className="p-3">{s.customerName}</td>
                          <td className="p-3 text-xs">{s.paymentMethod.replace('_', ' ')}</td>
                          <td className="p-3 text-right font-medium">{fmt(s.totalAmount)}</td>
                          <td className="p-3 text-right text-emerald-600 font-medium">{fmt(s.amountPaid)}</td>
                          <td className="p-3 text-right font-bold">{fmt(s.grossProfit)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Row({
  label,
  value,
  bold,
  muted,
  divider,
  tone,
}: {
  label: string;
  value: string;
  bold?: boolean;
  muted?: boolean;
  divider?: boolean;
  tone?: 'success' | 'danger';
}) {
  return (
    <div
      className={`flex justify-between items-center ${divider ? 'pt-2 border-t border-gray-200 dark:border-gray-800' : ''} ${
        bold ? 'font-bold text-gray-900 dark:text-white' : muted ? 'text-gray-500 text-xs' : 'text-gray-700 dark:text-gray-300'
      }`}
    >
      <span>{label}</span>
      <span
        className={
          tone === 'success'
            ? 'text-emerald-600 dark:text-emerald-400'
            : tone === 'danger'
            ? 'text-rose-600 dark:text-rose-400'
            : ''
        }
      >
        {value}
      </span>
    </div>
  );
}
