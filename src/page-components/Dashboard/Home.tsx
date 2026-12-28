'use client';

import MonthlySalesChart from "../../components/ecommerce/MonthlySalesChart";
import MonthlyTarget from "../../components/ecommerce/MonthlyTarget";
import RecentOrders from "../../components/ecommerce/RecentOrders";
import PageMeta from "../../components/common/PageMeta";
import { Transaction } from "../Transaction/Columns";
import AIInsightsDashboard from "../../components/ai/AIInsightsDashboard";
import { useDataRefresh } from "../../context/DataRefreshContext";
import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { Button } from "../../components/ui/button";
import { Link } from "@/lib/react-router-compat";
import { formatCurrency } from "@/utils/formatters";
import { waLink, debtReminderMessage } from "@/lib/utils/whatsapp";
import {
  RefreshCw,
  ScanLine,
  BookOpenCheck,
  Landmark,
  BarChart3,
  TrendingDown,
  Wallet,
  CreditCard,
  Banknote,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Truck,
  PackagePlus,
  Scale,
  Clock,
  MessageCircle,
  ClipboardList,
  BellRing,
} from "lucide-react";

interface Product {
  id: string;
  name: string;
  variants: string;
  category: string;
  price: number;
}

export interface CustomerDueAlert {
  saleId: string;
  orderId: string;
  customerId: string | null;
  customerName: string;
  customerPhone: string | null;
  totalAmount: number;
  amountPaid: number;
  outstandingBalance: number;
  dueDate: string;
  status: "overdue" | "due_today" | "due_soon" | "upcoming" | "no_date";
  daysDelta: number | null;
}

export interface PurchaseDueAlert {
  poId: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  supplierPhone: string | null;
  totalAmount: number;
  amountPaid: number;
  balanceOwed: number;
  dueDate: string | null;
  status: "overdue" | "due_today" | "due_soon" | "upcoming" | "no_date";
  daysDelta: number | null;
  itemsSummary: string;
}

export interface RecentPurchaseSummary {
  id: string;
  poNumber: string;
  supplierName: string;
  totalAmount: number;
  amountPaid: number;
  balanceOwed: number;
  dueDate: string | null;
  createdAt: string;
  itemsSummary: string;
}

export interface DashboardStatsPayload {
  revenue: number;
  todayBilled?: number;
  todayCreditIssued?: number;
  profit: number;
  grossProfit?: number;
  expenses?: number;
  cashExpenses?: number;
  bankExpenses?: number;
  salesCount: number;
  revenueChange: number;
  profitChange: number;
  salesChange: number;
  channels?: {
    cash: number;
    bank_transfer: number;
    card: number;
  };
  expectedTillCash?: number;
  monthRevenue?: number;
  monthExpenses?: number;
  monthNetProfit?: number;
  outstandingDebtors?: number;
  debtorsCount?: number;
  pendingProofsCount?: number;
  pendingOnlineOrdersCount?: number;
  todayPurchasesTotal?: number;
  todayPurchasesCount?: number;
  todayPurchasesKg?: number;
  monthPurchasesTotal?: number;
  unpaidPurchasesTotal?: number;
  unpaidPurchasesCount?: number;
  recentPurchases?: RecentPurchaseSummary[];
  totalStockKg?: number;
  lowStockCount?: number;
  inventoryCostValue?: number;
  dueAlerts?: {
    customerAlerts: CustomerDueAlert[];
    purchaseAlerts: PurchaseDueAlert[];
    summary: {
      overdueCustomersCount: number;
      dueTodayCustomersCount: number;
      dueSoonCustomersCount: number;
      overduePurchasesCount: number;
      dueTodayPurchasesCount: number;
      dueSoonPurchasesCount: number;
    };
  };
}

const fmtQty = (n: number) => {
  const rounded = Math.round(n * 1000) / 1000;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(1).replace(/0+$/, "").replace(/\.$/, "");
};

const fmtShortDate = (iso: string | null) => {
  if (!iso) return "No date";
  return new Date(iso).toLocaleDateString("en-NG", {
    day: "2-digit",
    month: "short",
  });
};

function UrgencyPill({
  status,
  daysDelta,
  dueDate,
}: {
  status: string;
  daysDelta: number | null;
  dueDate: string | null;
}) {
  if (status === "overdue") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-500/15 border border-rose-200/80 dark:border-rose-500/25 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
        <AlertTriangle className="h-3 w-3" />
        Overdue {Math.abs(daysDelta || 0)}d
      </span>
    );
  }
  if (status === "due_today") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/25 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
        <Clock className="h-3 w-3" />
        Due Today
      </span>
    );
  }
  if (status === "due_soon") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 dark:bg-blue-500/15 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:text-blue-300">
        Due in {daysDelta}d
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full bg-gray-100 dark:bg-gray-800 px-2 py-0.5 text-[11px] font-medium text-gray-600 dark:text-gray-300">
      {dueDate ? `Due ${fmtShortDate(dueDate)}` : "No date set"}
    </span>
  );
}

export default function Home({
  sales,
  shop,
  stats,
  onRefreshStats,
  onTargetUpdated,
}: {
  sales: Transaction[];
  shop: any;
  items: Product[];
  stats?: DashboardStatsPayload;
  onRefreshStats?: () => Promise<void>;
  onTargetUpdated?: (nextTarget: number) => void;
}) {
  const { refreshAll } = useDataRefresh();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([refreshAll(), onRefreshStats ? onRefreshStats() : Promise.resolve()]);
      toast.success("Dashboard data refreshed");
    } catch (error) {
      console.error("Error refreshing dashboard:", error);
      toast.error("Failed to refresh dashboard");
    } finally {
      setIsRefreshing(false);
    }
  };

  const finalStats: DashboardStatsPayload = stats || {
    revenue: 0,
    profit: 0,
    expenses: 0,
    salesCount: 0,
    revenueChange: 0,
    profitChange: 0,
    salesChange: 0,
    channels: { cash: 0, bank_transfer: 0, card: 0 },
  };

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const todayLabel = now.toLocaleDateString("en-NG", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const { ordersPerMonth, revenuePerMonth, fallbackMonthRevenue } = useMemo(() => {
    const orders = Array(12).fill(0);
    const rev = Array(12).fill(0);
    let thisMonth = 0;

    for (const sale of sales) {
      const date = new Date(sale.created_at);
      if (isNaN(date.getTime()) || date.getFullYear() !== currentYear) continue;
      const m = date.getMonth();
      const paid = Number(sale.amount_paid ?? sale.total_amount ?? 0);
      orders[m] += 1;
      rev[m] += paid;
      if (m === currentMonth) {
        thisMonth += paid;
      }
    }

    return {
      ordersPerMonth: orders,
      revenuePerMonth: rev,
      fallbackMonthRevenue: thisMonth,
    };
  }, [sales, currentYear, currentMonth]);

  const monthRevenue =
    typeof finalStats.monthRevenue === "number" ? finalStats.monthRevenue : fallbackMonthRevenue;

  const recentOrders = useMemo(
    () =>
      [...sales]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 6),
    [sales]
  );

  const channels = finalStats.channels || { cash: 0, bank_transfer: 0, card: 0 };
  const expectedTillCash = finalStats.expectedTillCash ?? channels.cash - (finalStats.cashExpenses || 0);
  const outstandingDebtors = finalStats.outstandingDebtors ?? 0;
  const unpaidPurchasesTotal = finalStats.unpaidPurchasesTotal ?? 0;
  const unpaidPurchasesCount = finalStats.unpaidPurchasesCount ?? 0;
  const pendingProofs = finalStats.pendingProofsCount ?? 0;

  const alertSummary = finalStats.dueAlerts?.summary || {
    overdueCustomersCount: 0,
    dueTodayCustomersCount: 0,
    dueSoonCustomersCount: 0,
    overduePurchasesCount: 0,
    dueTodayPurchasesCount: 0,
    dueSoonPurchasesCount: 0,
  };
  const customerAlerts = finalStats.dueAlerts?.customerAlerts || [];
  const purchaseAlerts = finalStats.dueAlerts?.purchaseAlerts || [];
  const recentPurchases = finalStats.recentPurchases || [];

  const totalUrgentAlerts =
    alertSummary.overdueCustomersCount +
    alertSummary.dueTodayCustomersCount +
    alertSummary.overduePurchasesCount +
    alertSummary.dueTodayPurchasesCount;

  return (
    <>
      <PageMeta
        title={`${shop?.name || "Supashop"} · Executive Dashboard`}
        description="Live sales, stock purchases, payment due alerts, and financial control center"
      />

      <div className="space-y-6">
        {/* Executive Header & Action Strip */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-gray-950 dark:text-white">
                {shop?.name || "Shop"} Overview
              </h1>
              {totalUrgentAlerts > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/25 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  <BellRing className="h-3 w-3" />
                  {totalUrgentAlerts} payment alert{totalUrgentAlerts === 1 ? "" : "s"} due
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs sm:text-sm text-gray-500 dark:text-gray-400">
              {todayLabel} · Live visibility into meat bought, stock on hand, sales, and who needs to pay.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/pos"
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-brand-700 transition-colors"
            >
              <ScanLine className="w-3.5 h-3.5" />
              Record Sale
            </Link>
            <Link
              href="/purchase-orders?new=1"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 transition-colors"
            >
              <PackagePlus className="w-3.5 h-3.5" />
              Buy Stock
            </Link>
            <Link
              href="/reports/daily"
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 px-3 py-2 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
            >
              <ClipboardList className="w-3.5 h-3.5 text-brand-600" />
              BOD / EOD
            </Link>
            <Link
              href="/reconciliation"
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 px-3 py-2 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
            >
              <BookOpenCheck className="w-3.5 h-3.5 text-emerald-600" />
              Cashbook
            </Link>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="h-8.5 rounded-xl gap-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </div>

        {/* Top 5 Executive KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {/* 1. Sold Today */}
          <Link
            href="/sales"
            className="group rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-xs hover:border-brand-300 dark:hover:border-brand-700 transition"
          >
            <div className="flex items-center justify-between text-xs font-medium text-gray-500">
              <span>Sold Today (Billed)</span>
              <BarChart3 className="h-4 w-4 text-brand-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-gray-950 dark:text-white tabular-nums">
              {formatCurrency(finalStats.todayBilled ?? finalStats.revenue)}
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {finalStats.salesCount} order{finalStats.salesCount === 1 ? "" : "s"} · Cash in{" "}
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                {formatCurrency(finalStats.revenue)}
              </span>
            </p>
          </Link>

          {/* 2. Bought Today (Stock Purchases) */}
          <Link
            href="/purchase-orders"
            className="group rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-xs hover:border-emerald-300 dark:hover:border-emerald-700 transition"
          >
            <div className="flex items-center justify-between text-xs font-medium text-gray-500">
              <span>Bought Today</span>
              <Truck className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-gray-950 dark:text-white tabular-nums">
              {formatCurrency(finalStats.todayPurchasesTotal ?? 0)}
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {finalStats.todayPurchasesKg ? `${fmtQty(finalStats.todayPurchasesKg)} kg · ` : ""}
              {finalStats.todayPurchasesCount || 0} batch{(finalStats.todayPurchasesCount || 0) === 1 ? "" : "es"} · Mo:{" "}
              {formatCurrency(finalStats.monthPurchasesTotal ?? 0)}
            </p>
          </Link>

          {/* 3. Customers Owe Us (Receivables) */}
          <Link
            href="/dashboard/debtors"
            className="group rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-xs hover:border-amber-300 dark:hover:border-amber-700 transition"
          >
            <div className="flex items-center justify-between text-xs font-medium text-gray-500">
              <span>Customers Owe Us</span>
              <Wallet className="h-4 w-4 text-amber-500" />
            </div>
            <p
              className={`mt-2 text-2xl font-bold tabular-nums ${
                outstandingDebtors > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {formatCurrency(outstandingDebtors)}
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {finalStats.debtorsCount || 0} unpaid ·{" "}
              <span className={alertSummary.overdueCustomersCount > 0 ? "text-rose-600 font-semibold" : ""}>
                {alertSummary.overdueCustomersCount} overdue
              </span>
            </p>
          </Link>

          {/* 4. We Owe Suppliers (Unpaid Purchases) */}
          <Link
            href="/purchase-orders?tab=unpaid"
            className="group rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-xs hover:border-rose-300 dark:hover:border-rose-700 transition"
          >
            <div className="flex items-center justify-between text-xs font-medium text-gray-500">
              <span>We Owe Suppliers</span>
              <AlertTriangle className="h-4 w-4 text-rose-500" />
            </div>
            <p
              className={`mt-2 text-2xl font-bold tabular-nums ${
                unpaidPurchasesTotal > 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {formatCurrency(unpaidPurchasesTotal)}
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {unpaidPurchasesCount} unpaid ·{" "}
              <span className={alertSummary.overduePurchasesCount > 0 ? "text-rose-600 font-semibold" : ""}>
                {alertSummary.overduePurchasesCount} overdue
              </span>
            </p>
          </Link>

          {/* 5. Cold-Room Stock on Hand */}
          <Link
            href="/products"
            className="group rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-xs hover:border-indigo-300 dark:hover:border-indigo-700 transition"
          >
            <div className="flex items-center justify-between text-xs font-medium text-gray-500">
              <span>Stock on Hand</span>
              <Scale className="h-4 w-4 text-indigo-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-gray-950 dark:text-white tabular-nums">
              {fmtQty(finalStats.totalStockKg ?? 0)} kg
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Val: {formatCurrency(finalStats.inventoryCostValue ?? 0)}
              {(finalStats.lowStockCount || 0) > 0 && (
                <span className="text-amber-600 font-medium"> · {finalStats.lowStockCount} low</span>
              )}
            </p>
          </Link>
        </div>

        {/* LIVE PAYMENT DUE ALERTS (Customers Due to Pay Us  |  Our Unpaid Purchases Due) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Panel A: Customer Payment Due Alerts */}
          <section className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden shadow-xs">
            <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <BellRing className="w-4 h-4 text-amber-500" />
                  Customer Payment Alerts
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Agreed payment timelines from companies owing you
                </p>
              </div>
              <Link
                href="/dashboard/debtors"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline shrink-0"
              >
                Collect <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {customerAlerts.length === 0 ? (
              <div className="p-8 text-center">
                <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto mb-2" />
                <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
                  All customer invoices are paid up
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  When you sell on credit or part payment with a due date, reminders appear here automatically.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-gray-800 max-h-[340px] overflow-y-auto">
                {customerAlerts.slice(0, 8).map((alert) => {
                  const waHref = alert.customerPhone
                    ? waLink(
                        alert.customerPhone,
                        debtReminderMessage({
                          shopName: shop?.name || "our shop",
                          customerName: alert.customerName,
                          outstandingBalance: alert.outstandingBalance,
                        })
                      )
                    : null;
                  return (
                    <div
                      key={alert.saleId}
                      className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-gray-50/70 dark:hover:bg-gray-800/40"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          {alert.customerId ? (
                            <Link
                              href={`/customers/${alert.customerId}`}
                              className="text-sm font-semibold text-gray-900 dark:text-white hover:text-brand-600 truncate"
                            >
                              {alert.customerName}
                            </Link>
                          ) : (
                            <span className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                              {alert.customerName}
                            </span>
                          )}
                          <UrgencyPill
                            status={alert.status}
                            daysDelta={alert.daysDelta}
                            dueDate={alert.dueDate}
                          />
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">
                          #{alert.orderId} · Agreed date: {fmtShortDate(alert.dueDate)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                          <p className="text-sm font-bold text-gray-950 dark:text-white tabular-nums">
                            {formatCurrency(alert.outstandingBalance)}
                          </p>
                        </div>
                        {waHref && (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Send WhatsApp payment reminder"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Panel B: Unpaid Stock Purchases Due (Supplier Payables) */}
          <section className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden shadow-xs">
            <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <Truck className="w-4 h-4 text-rose-500" />
                  Unpaid Stock Purchases (Due to Suppliers)
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Meat purchases you haven&apos;t paid in full yet
                </p>
              </div>
              <Link
                href="/purchase-orders?tab=unpaid"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline shrink-0"
              >
                Manage <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {purchaseAlerts.length === 0 ? (
              <div className="p-8 text-center">
                <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto mb-2" />
                <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
                  No unpaid stock purchases
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  All supplier bills are settled. Click <strong>Buy Stock</strong> to record your next meat purchase.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-gray-800 max-h-[340px] overflow-y-auto">
                {purchaseAlerts.slice(0, 8).map((po) => (
                  <div
                    key={po.poId}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-gray-50/70 dark:hover:bg-gray-800/40"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                          {po.supplierName}
                        </span>
                        <UrgencyPill
                          status={po.status}
                          daysDelta={po.daysDelta}
                          dueDate={po.dueDate}
                        />
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5 truncate">
                        {po.poNumber} · {po.itemsSummary || "Stock purchase"}
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="text-right">
                        <p className="text-sm font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                          {formatCurrency(po.balanceOwed)}
                        </p>
                        {po.amountPaid > 0 && (
                          <p className="text-[10px] text-gray-400">
                            Paid {formatCurrency(po.amountPaid)}
                          </p>
                        )}
                      </div>
                      <Link
                        href="/purchase-orders?tab=unpaid"
                        className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Pay
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Today's Cashflow Channels Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4">
            <div className="flex items-center justify-between text-xs text-gray-500">
              <span>Expected Cash Till</span>
              <Banknote className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="mt-1.5 text-lg font-bold text-gray-900 dark:text-white tabular-nums">
              {formatCurrency(expectedTillCash)}
            </p>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Cash in {formatCurrency(channels.cash)} − exp {formatCurrency(finalStats.cashExpenses || 0)}
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4">
            <div className="flex items-center justify-between text-xs text-gray-500">
              <span>Bank Transfers Today</span>
              <Landmark className="w-4 h-4 text-blue-600" />
            </div>
            <p className="mt-1.5 text-lg font-bold text-gray-900 dark:text-white tabular-nums">
              {formatCurrency(channels.bank_transfer)}
            </p>
            <p className="text-[11px] text-gray-400 mt-0.5">
              {pendingProofs > 0 ? (
                <Link href="/sales" className="text-amber-600 font-medium hover:underline">
                  {pendingProofs} receipt{pendingProofs === 1 ? "" : "s"} to verify →
                </Link>
              ) : (
                <Link href="/bank-reconciliation" className="hover:underline">
                  Match bank statement →
                </Link>
              )}
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4">
            <div className="flex items-center justify-between text-xs text-gray-500">
              <span>POS / Card Today</span>
              <CreditCard className="w-4 h-4 text-indigo-600" />
            </div>
            <p className="mt-1.5 text-lg font-bold text-gray-900 dark:text-white tabular-nums">
              {formatCurrency(channels.card)}
            </p>
            <p className="text-[11px] text-gray-400 mt-0.5">Terminal settlements</p>
          </div>

          <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4">
            <div className="flex items-center justify-between text-xs text-gray-500">
              <span>Today&apos;s Net Profit</span>
              <TrendingDown className="w-4 h-4 text-rose-500" />
            </div>
            <p
              className={`mt-1.5 text-lg font-bold tabular-nums ${
                finalStats.profit >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {formatCurrency(finalStats.profit)}
            </p>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Expenses: {formatCurrency(finalStats.expenses || 0)}
            </p>
          </div>
        </div>

        {/* Recent Sales & Recent Stock Purchases */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-7">
            <RecentOrders orders={recentOrders} />
          </div>

          <div className="xl:col-span-5 rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden shadow-xs">
            <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                  Recent Stock Purchases
                </h3>
                <p className="text-xs text-gray-500">Latest meat batches bought from suppliers</p>
              </div>
              <Link
                href="/purchase-orders"
                className="text-xs font-semibold text-brand-600 hover:underline"
              >
                View all
              </Link>
            </div>
            {recentPurchases.length === 0 ? (
              <div className="p-8 text-center text-xs text-gray-500">
                No purchases recorded yet. Use <strong>Buy Stock</strong> to log incoming meat batches.
              </div>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {recentPurchases.map((po) => (
                  <div key={po.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                        {po.supplierName}
                      </p>
                      <p className="text-xs text-gray-500 truncate">
                        {po.itemsSummary || po.poNumber} · {fmtShortDate(po.createdAt)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-semibold text-gray-900 dark:text-white tabular-nums">
                        {formatCurrency(po.totalAmount)}
                      </p>
                      {po.balanceOwed > 0.01 ? (
                        <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                          Owe {formatCurrency(po.balanceOwed)}
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                          Paid
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Monthly Trend & Target */}
        <div className="grid grid-cols-12 gap-5">
          <div className="col-span-12 xl:col-span-8">
            <MonthlySalesChart
              sales={ordersPerMonth}
              revenue={revenuePerMonth}
              year={currentYear}
            />
          </div>
          <div className="col-span-12 xl:col-span-4">
            <MonthlyTarget
              revenue={monthRevenue}
              target={Number(shop?.target || 0)}
              today={finalStats.revenue}
              onTargetUpdated={onTargetUpdated}
            />
          </div>
        </div>

        {/* AI Insights */}
        <AIInsightsDashboard />
      </div>
    </>
  );
}
