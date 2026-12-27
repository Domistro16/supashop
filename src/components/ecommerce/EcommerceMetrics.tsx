import { ArrowDownIcon, ArrowUpIcon } from "../../icons";
import Badge from "../ui/badge/Badge";
import { formatCurrency, formatPercentage } from "@/utils/formatters";
import { ShoppingBag, Banknote, TrendingUp, TrendingDown } from "lucide-react";

export default function EcommerceMetrics({
  sales,
  revenue,
  revenueChange,
  salesChange,
  profit,
  profitChange,
  expenses = 0,
}: {
  sales: number;
  revenue: number;
  revenueChange: number;
  salesChange: number;
  profit?: number;
  profitChange?: number;
  expenses?: number;
}) {
  const renderDelta = (change?: number) => {
    if (change === undefined || change === 0) {
      return (
        <span className="inline-flex items-center rounded-full bg-gray-100 dark:bg-gray-800 px-2 py-0.5 text-[11px] font-medium text-gray-600 dark:text-gray-400">
          0%
        </span>
      );
    }
    return (
      <Badge color={change > 0 ? "success" : "error"} size="sm">
        {change > 0 ? <ArrowUpIcon /> : <ArrowDownIcon />}
        {formatPercentage(Math.abs(change))}
      </Badge>
    );
  };

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      <div className="rounded-xl border border-gray-200 bg-white p-3.5 sm:p-4 dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="flex items-center justify-between">
          <div className="flex items-center justify-center w-9 h-9 bg-blue-50 text-blue-600 rounded-lg dark:bg-blue-500/15 dark:text-blue-400">
            <Banknote className="w-5 h-5" />
          </div>
          {renderDelta(revenueChange)}
        </div>
        <div className="mt-3">
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Today&apos;s Cash In
          </span>
          <h4 className="mt-1 font-bold text-gray-900 text-lg sm:text-xl dark:text-white truncate">
            {formatCurrency(revenue)}
          </h4>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-3.5 sm:p-4 dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="flex items-center justify-between">
          <div className="flex items-center justify-center w-9 h-9 bg-emerald-50 text-emerald-600 rounded-lg dark:bg-emerald-500/15 dark:text-emerald-400">
            <TrendingUp className="w-5 h-5" />
          </div>
          {renderDelta(profitChange)}
        </div>
        <div className="mt-3">
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Today&apos;s Net Profit
          </span>
          <h4 className={`mt-1 font-bold text-lg sm:text-xl truncate ${(profit || 0) < 0 ? "text-red-600 dark:text-red-400" : "text-gray-900 dark:text-white"}`}>
            {formatCurrency(profit || 0)}
          </h4>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-3.5 sm:p-4 dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="flex items-center justify-between">
          <div className="flex items-center justify-center w-9 h-9 bg-rose-50 text-rose-600 rounded-lg dark:bg-rose-500/15 dark:text-rose-400">
            <TrendingDown className="w-5 h-5" />
          </div>
          <span className="text-[11px] font-medium text-gray-400">Outflow</span>
        </div>
        <div className="mt-3">
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Today&apos;s Expenses
          </span>
          <h4 className="mt-1 font-bold text-gray-900 text-lg sm:text-xl dark:text-white truncate">
            {formatCurrency(expenses)}
          </h4>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-3.5 sm:p-4 dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="flex items-center justify-between">
          <div className="flex items-center justify-center w-9 h-9 bg-indigo-50 text-indigo-600 rounded-lg dark:bg-indigo-500/15 dark:text-indigo-400">
            <ShoppingBag className="w-5 h-5" />
          </div>
          {renderDelta(salesChange)}
        </div>
        <div className="mt-3">
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Today&apos;s Orders
          </span>
          <h4 className="mt-1 font-bold text-gray-900 text-lg sm:text-xl dark:text-white">
            {sales}
          </h4>
        </div>
      </div>
    </div>
  );
}
