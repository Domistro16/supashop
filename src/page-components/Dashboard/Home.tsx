import EcommerceMetrics from "../../components/ecommerce/EcommerceMetrics";
import MonthlySalesChart from "../../components/ecommerce/MonthlySalesChart";
import MonthlyTarget from "../../components/ecommerce/MonthlyTarget";
import RecentOrders from "../../components/ecommerce/RecentOrders";
import PageMeta from "../../components/common/PageMeta";
import { Transaction } from "../Transaction/Columns";
import AIInsightsDashboard from "../../components/ai/AIInsightsDashboard";
import CustomerStats from "../../components/customers/CustomerStats";
import { useDataRefresh } from "../../context/DataRefreshContext";
import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { Button } from "../../components/ui/button";
import { Link } from "@/lib/react-router-compat";
import { formatCurrency } from "@/utils/formatters";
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
  AlertCircle,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";

interface Product {
  id: string;
  name: string;
  variants: string;
  category: string;
  price: number;
}

export interface DashboardStatsPayload {
  revenue: number;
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

  // Compute current-year monthly orders and cash revenue cleanly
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
  const pendingProofs = finalStats.pendingProofsCount ?? 0;

  return (
    <>
      <PageMeta
        title="Supashop Dashboard"
        description="Financial control center for your shop"
      />

      {/* Header & Quick Actions */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
            {shop?.name ? `${shop.name} Overview` : "Shop Dashboard"}
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
            Live cashbook, sales channels, and financial pulse — no spreadsheets needed.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={handleRefresh}
            disabled={isRefreshing}
            variant="outline"
            size="sm"
            className="flex items-center gap-1.5 text-xs sm:text-sm"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Link
            href="/pos"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
          >
            <ScanLine className="w-4 h-4" />
            New Sale (POS)
          </Link>
        </div>
      </div>

      {/* 1-Click Core Workflows Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 mb-4">
        <Link
          href="/reconciliation"
          className="group flex items-center justify-between rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-white/[0.03] p-3 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <BookOpenCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white truncate">
                Daily Cashbook
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                Close till & count cash
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-blue-600 shrink-0" />
        </Link>

        <Link
          href="/bank-reconciliation"
          className="group flex items-center justify-between rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-white/[0.03] p-3 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Landmark className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white truncate">
                Bank Statement
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                Auto-match transfers
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-blue-600 shrink-0" />
        </Link>

        <Link
          href="/reports/sales"
          className="group flex items-center justify-between rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-white/[0.03] p-3 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-purple-50 dark:bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white truncate">
                P&amp;L &amp; Analytics
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                True profit &amp; CSV export
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-blue-600 shrink-0" />
        </Link>

        <Link
          href="/dashboard/expenses"
          className="group flex items-center justify-between rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-white/[0.03] p-3 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white truncate">
                Log Expense
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                Cash or bank outflow
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-blue-600 shrink-0" />
        </Link>
      </div>

      {/* Main KPI Row */}
      <div className="mb-4">
        <EcommerceMetrics
          sales={finalStats.salesCount}
          revenue={finalStats.revenue}
          revenueChange={finalStats.revenueChange}
          salesChange={finalStats.salesChange}
          profit={finalStats.profit}
          profitChange={finalStats.profitChange}
          expenses={finalStats.expenses || 0}
        />
      </div>

      {/* Today's Payment Channels & Actionable Financial Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 mb-4">
        <div className="lg:col-span-7 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-white/[0.03] p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                Today&apos;s Money by Channel
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Includes cash sales, transfer receipts, and debt collections received today
              </p>
            </div>
            <Link
              href="/reconciliation"
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Reconcile Till →
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/40 p-3">
              <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
                <Banknote className="w-3.5 h-3.5" />
                Cash In
              </div>
              <p className="mt-1 text-sm sm:text-base font-bold text-gray-900 dark:text-white">
                {formatCurrency(channels.cash)}
              </p>
            </div>
            <div className="rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 p-3">
              <div className="flex items-center gap-1.5 text-blue-700 dark:text-blue-300 text-xs font-medium">
                <Landmark className="w-3.5 h-3.5" />
                Bank Transfer
              </div>
              <p className="mt-1 text-sm sm:text-base font-bold text-gray-900 dark:text-white">
                {formatCurrency(channels.bank_transfer)}
              </p>
            </div>
            <div className="rounded-lg bg-purple-50/70 dark:bg-purple-950/30 border border-purple-100 dark:border-purple-900/40 p-3">
              <div className="flex items-center gap-1.5 text-purple-700 dark:text-purple-300 text-xs font-medium">
                <CreditCard className="w-3.5 h-3.5" />
                POS / Card
              </div>
              <p className="mt-1 text-sm sm:text-base font-bold text-gray-900 dark:text-white">
                {formatCurrency(channels.card)}
              </p>
            </div>
            <div className="rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 p-3">
              <div className="flex items-center gap-1.5 text-gray-700 dark:text-gray-300 text-xs font-medium">
                <Wallet className="w-3.5 h-3.5" />
                Expected Till
              </div>
              <p className="mt-1 text-sm sm:text-base font-bold text-gray-900 dark:text-white">
                {formatCurrency(expectedTillCash)}
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-white/[0.03] p-4 flex flex-col justify-between">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white mb-2.5">
            Needs Attention
          </h2>
          <div className="space-y-2">
            <Link
              href="/sales?tab=verify"
              className="flex items-center justify-between rounded-lg border border-gray-100 dark:border-gray-800 px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors"
            >
              <div className="flex items-center gap-2">
                {pendingProofs > 0 ? (
                  <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                )}
                <span className="text-xs sm:text-sm text-gray-700 dark:text-gray-300">
                  Transfer receipts to verify
                </span>
              </div>
              <span
                className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                  pendingProofs > 0
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                    : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                }`}
              >
                {pendingProofs}
              </span>
            </Link>

            <Link
              href="/dashboard/debtors"
              className="flex items-center justify-between rounded-lg border border-gray-100 dark:border-gray-800 px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors"
            >
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-rose-500 shrink-0" />
                <span className="text-xs sm:text-sm text-gray-700 dark:text-gray-300">
                  Outstanding debtors ({finalStats.debtorsCount || 0})
                </span>
              </div>
              <span className="text-xs sm:text-sm font-bold text-rose-600 dark:text-rose-400">
                {formatCurrency(outstandingDebtors)}
              </span>
            </Link>

            <Link
              href="/reports/sales"
              className="flex items-center justify-between rounded-lg border border-gray-100 dark:border-gray-800 px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors"
            >
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-500 shrink-0" />
                <span className="text-xs sm:text-sm text-gray-700 dark:text-gray-300">
                  This month&apos;s net profit
                </span>
              </div>
              <span className="text-xs sm:text-sm font-bold text-gray-900 dark:text-white">
                {formatCurrency(finalStats.monthNetProfit ?? 0)}
              </span>
            </Link>
          </div>
        </div>
      </div>

      {/* Charts & Target */}
      <div className="grid grid-cols-12 gap-3 sm:gap-4">
        <div className="col-span-12 xl:col-span-7">
          <MonthlySalesChart
            sales={ordersPerMonth}
            revenue={revenuePerMonth}
            year={currentYear}
          />
        </div>

        <div className="col-span-12 xl:col-span-5">
          <MonthlyTarget
            revenue={monthRevenue}
            target={Number(shop?.target) || 0}
            today={finalStats.revenue}
            onTargetUpdated={onTargetUpdated}
          />
        </div>

        <div className="col-span-12">
          <AIInsightsDashboard />
        </div>

        <div className="col-span-12">
          <CustomerStats />
        </div>

        <div className="col-span-12">
          <RecentOrders orders={recentOrders} />
        </div>
      </div>
    </>
  );
}
