import ComponentCard from "@/components/common/ComponentCard";
import { columns, Transaction } from "./Columns";
import { DataTable } from "./DataTable";
import PageBreadcrumb from "@/components/common/PageBreadCrumb";
import PageMeta from "@/components/common/PageMeta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDataRefresh } from "@/context/DataRefreshContext";
import {
  CheckCircle2,
  Eye,
  FileText,
  Landmark,
  LayoutGrid,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Table as TableIcon,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { Link, useNavigate } from "@/lib/react-router-compat";
import BarcodeScanner from "@/components/common/BarcodeScanner";
import { parseOrderPickupCode } from "@/lib/utils/orderPickupCode";
import api from "@/lib/api";

type ViewMode = "cards" | "table";
type TabMode = "all" | "verify";
type DatePreset = "all" | "today" | "yesterday" | "7d" | "month";

const currencyFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat("en-NG", {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function formatDateLabel(dateValue: string) {
  const date = new Date(dateValue);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  if (isSameDay(date, today)) return "Today";
  if (isSameDay(date, yesterday)) return "Yesterday";
  return new Intl.DateTimeFormat("en-NG", { weekday: "short", month: "short", day: "numeric" }).format(date);
}

function getInitials(text?: string | null) {
  if (!text) return "TX";
  const parts = text.trim().split(" ");
  const first = parts[0]?.[0];
  const last = parts[parts.length - 1]?.[0];
  return `${first ?? ""}${last ?? ""}`.toUpperCase() || "TX";
}

function paymentMethodBadge(method?: string) {
  if (method === "bank_transfer") {
    return { label: "Transfer", cls: "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300" };
  }
  if (method === "card") {
    return { label: "POS / Card", cls: "bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300" };
  }
  return { label: "Cash", cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300" };
}

function TransactionCard({
  tx,
  onOpen,
}: {
  tx: Transaction;
  onOpen: (orderId: string) => void;
}) {
  const dateLabel = formatDateLabel(tx.created_at);
  const customerName = tx.customer?.name || "Walk-in customer";
  const methodBadge = paymentMethodBadge(tx.payment_method);
  const outstanding = Number(tx.outstanding_balance || 0);

  return (
    <div className="rounded-xl border border-gray-200 bg-white/90 shadow-xs dark:border-white/[0.06] dark:bg-white/[0.03] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 hover:border-blue-200 dark:hover:border-blue-800 transition-colors">
      <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
        <div className="h-10 w-10 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-100 flex items-center justify-center font-semibold text-xs shrink-0">
          {getInitials(customerName)}
        </div>
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-sm sm:text-base font-semibold text-gray-900 dark:text-white">
              #{tx.order_id}
            </p>
            <Badge variant="secondary" className="text-[11px]">
              {dateLabel}
            </Badge>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${methodBadge.cls}`}>
              {methodBadge.label}
            </span>
            {tx.is_online_order && (
              <span className="rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300 px-2 py-0.5 text-[10px] font-semibold">
                Online
              </span>
            )}
            {tx.payment_status === "pending" && (
              <span className="rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300 px-2 py-0.5 text-[10px] font-semibold">
                Pending {outstanding > 0 ? `(${currencyFormatter.format(outstanding)})` : ""}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 truncate">
            {customerName}
            {tx.customer?.phone ? ` • ${tx.customer.phone}` : ""}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-500">
            Recorded by {tx.staff_id || "—"} · {dateFormatter.format(new Date(tx.created_at))}
          </p>
        </div>
      </div>
      <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto">
        <div className="text-left sm:text-right">
          <p
            className={`text-base sm:text-lg font-bold ${
              tx.payment_status === "pending"
                ? "text-amber-600 dark:text-amber-400"
                : "text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {currencyFormatter.format(Number(tx.total_amount || 0))}
          </p>
          {tx.proof_of_payment && (
            <span className="text-[11px] text-blue-600 dark:text-blue-400 font-medium">
              Receipt attached
            </span>
          )}
        </div>
        <Button variant="outline" size="sm" className="text-xs" onClick={() => onOpen(tx.order_id)}>
          Details
        </Button>
      </div>
    </div>
  );
}

export default function Transactions({ sales }: { sales: Transaction[] }) {
  const navigate = useNavigate();
  const { refreshSales } = useDataRefresh();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [activeTab, setActiveTab] = useState<TabMode>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [datePreset, setDatePreset] = useState<DatePreset>("all");
  const [methodFilter, setMethodFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [scanOrderOpen, setScanOrderOpen] = useState(false);
  const [previewProof, setPreviewProof] = useState<{ url: string; orderId: string } | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get("tab") === "verify") {
      setActiveTab("verify");
    }
  }, []);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshSales();
      toast.success("Transactions refreshed");
    } catch (error) {
      console.error("Error refreshing transactions:", error);
      toast.error("Failed to refresh transactions");
    } finally {
      setIsRefreshing(false);
    }
  };

  // Pending receipts / bank transfers waiting for verification
  const verificationQueue = useMemo(() => {
    return sales
      .filter((tx) => {
        const isPending = tx.payment_status === "pending" || Number(tx.outstanding_balance || 0) > 0;
        const isTransferOrOnline = tx.payment_method === "bank_transfer" || tx.is_online_order || Boolean(tx.proof_of_payment);
        return isPending && isTransferOrOnline;
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [sales]);

  const filteredSales = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfYesterday = new Date(startOfToday);
    startOfYesterday.setDate(startOfYesterday.getDate() - 1);
    const startOf7d = new Date(startOfToday);
    startOf7d.setDate(startOf7d.getDate() - 6);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const term = searchTerm.trim().toLowerCase();

    return sales.filter((tx) => {
      const txDate = new Date(tx.created_at);
      if (datePreset === "today" && txDate < startOfToday) return false;
      if (datePreset === "yesterday" && (txDate < startOfYesterday || txDate >= startOfToday)) return false;
      if (datePreset === "7d" && txDate < startOf7d) return false;
      if (datePreset === "month" && txDate < startOfMonth) return false;

      if (methodFilter !== "all" && (tx.payment_method || "cash") !== methodFilter) return false;

      if (statusFilter === "completed" && tx.payment_status !== "completed") return false;
      if (statusFilter === "pending" && tx.payment_status !== "pending") return false;
      if (statusFilter === "online" && !tx.is_online_order) return false;

      if (!term) return true;
      const customer = tx.customer?.name?.toLowerCase() || "";
      const phone = tx.customer?.phone?.toLowerCase() || "";
      return (
        tx.order_id?.toLowerCase().includes(term) ||
        tx.staff_id?.toLowerCase().includes(term) ||
        customer.includes(term) ||
        phone.includes(term)
      );
    });
  }, [sales, searchTerm, datePreset, methodFilter, statusFilter]);

  const sortedSales = useMemo(
    () => [...filteredSales].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    [filteredSales]
  );

  const summary = useMemo(() => {
    let volume = 0;
    let cash = 0;
    let bank = 0;
    let card = 0;
    let outstanding = 0;

    for (const tx of filteredSales) {
      const total = Number(tx.total_amount || 0);
      const paid = Number(tx.amount_paid ?? (tx.payment_status === "completed" ? total : 0));
      volume += total;
      outstanding += Number(tx.outstanding_balance || 0);
      if (tx.payment_method === "bank_transfer") bank += paid;
      else if (tx.payment_method === "card") card += paid;
      else cash += paid;
    }

    return { volume, cash, bank, card, outstanding };
  }, [filteredSales]);

  const handleOrderScan = (code: string) => {
    const parsed = parseOrderPickupCode(code);
    if (!parsed) {
      toast.error("Scanned code is not a valid order reference");
      return;
    }
    setScanOrderOpen(false);
    const target = parsed.saleId || parsed.orderId;
    if (!target) {
      toast.error("Scanned code is missing an order reference");
      return;
    }
    toast.success("Order found");
    navigate(`/sales/${target}`);
  };

  const handleQuickApprove = async (tx: Transaction) => {
    const remaining = Number(tx.outstanding_balance || tx.total_amount || 0);
    if (remaining <= 0) return;
    setApprovingId(tx.id);
    try {
      await api.sales.updatePayment(tx.id, {
        amountPaid: remaining,
        paymentMethod: tx.payment_method || "bank_transfer",
      });
      toast.success(`Payment verified for #${tx.order_id}`);
      await refreshSales();
    } catch (err: any) {
      toast.error(err?.message || "Failed to verify payment");
    } finally {
      setApprovingId(null);
    }
  };

  return (
    <div className="container mx-auto py-3 sm:py-5">
      <PageMeta title="Transactions & Receipts | Supashop" description="Filter sales and verify transfer receipts" />
      <PageBreadcrumb pageTitle="Transactions & Receipts" />

      {/* Top Tabs & Primary Actions */}
      <div className="mb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-gray-100 dark:bg-gray-900 p-1 border border-gray-200 dark:border-gray-800">
          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
              activeTab === "all"
                ? "bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-xs"
                : "text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
            }`}
          >
            All Transactions ({sales.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("verify")}
            className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors flex items-center gap-1.5 ${
              activeTab === "verify"
                ? "bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-xs"
                : "text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
            }`}
          >
            <ShieldCheck className="w-4 h-4 text-amber-500" />
            Receipt Queue
            {verificationQueue.length > 0 && (
              <span className="rounded-full bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.5">
                {verificationQueue.length}
              </span>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/pos"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            New Sale
          </Link>
          <Button onClick={() => setScanOrderOpen(true)} variant="outline" size="sm" className="gap-1.5">
            <QrCode className="h-4 w-4" />
            Scan QR
          </Button>
          <Button onClick={handleRefresh} disabled={isRefreshing} variant="outline" size="sm" className="gap-1.5">
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button onClick={() => navigate("/reports/sales")} variant="outline" size="sm" className="gap-1.5">
            <FileText className="h-4 w-4" />
            P&amp;L Report
          </Button>
        </div>
      </div>

      {activeTab === "verify" ? (
        <ComponentCard
          title="Transfer & Online Receipt Verification Queue"
          desc="Verify incoming bank transfer alerts and uploaded customer receipts in one click"
        >
          {verificationQueue.length === 0 ? (
            <div className="py-12 text-center">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
              <p className="text-sm font-medium text-gray-900 dark:text-white">
                All transfer and online receipts are verified!
              </p>
              <p className="text-xs text-gray-500 mt-1">
                New bank transfer alerts and online store orders awaiting confirmation will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {verificationQueue.map((tx) => {
                const remaining = Number(tx.outstanding_balance || tx.total_amount || 0);
                return (
                  <div
                    key={tx.id}
                    className="rounded-xl border border-amber-200/80 dark:border-amber-900/40 bg-amber-50/30 dark:bg-amber-950/10 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-gray-900 dark:text-white">#{tx.order_id}</span>
                        {tx.is_online_order && (
                          <Badge className="bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-200">
                            Online Store
                          </Badge>
                        )}
                        <span className="inline-flex items-center gap-1 text-xs text-blue-700 dark:text-blue-300 font-medium">
                          <Landmark className="w-3.5 h-3.5" />
                          {(tx.payment_method || "bank_transfer").replace("_", " ")}
                        </span>
                      </div>
                      <p className="text-sm text-gray-700 dark:text-gray-300">
                        {tx.customer?.name || "Walk-in customer"}
                        {tx.customer?.phone ? ` · ${tx.customer.phone}` : ""}
                      </p>
                      <p className="text-xs text-gray-500">
                        {dateFormatter.format(new Date(tx.created_at))} · Order Total:{" "}
                        <strong>{currencyFormatter.format(Number(tx.total_amount || 0))}</strong> · Due:{" "}
                        <strong className="text-amber-700 dark:text-amber-400">
                          {currencyFormatter.format(remaining)}
                        </strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {tx.proof_of_payment ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setPreviewProof({ url: tx.proof_of_payment!, orderId: tx.order_id })}
                          className="gap-1.5"
                        >
                          <Eye className="w-4 h-4" />
                          View Receipt
                        </Button>
                      ) : (
                        <span className="text-xs text-amber-700 dark:text-amber-400 px-2 py-1 rounded bg-amber-100/70 dark:bg-amber-900/30">
                          No image uploaded
                        </span>
                      )}
                      <Button variant="outline" size="sm" onClick={() => navigate(`/sales/${tx.order_id}`)}>
                        Inspect
                      </Button>
                      <Button
                        size="sm"
                        disabled={approvingId === tx.id}
                        onClick={() => handleQuickApprove(tx)}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {approvingId === tx.id ? "Verifying..." : "Confirm Paid"}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ComponentCard>
      ) : (
        <>
          {/* Filter Bar */}
          <div className="mb-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-white/[0.03] p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <Input
                placeholder="Search order #, customer, phone, staff..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="lg:col-span-2 h-9 text-sm dark:bg-gray-900"
              />
              <select
                value={datePreset}
                onChange={(e) => setDatePreset(e.target.value as DatePreset)}
                className="h-9 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 text-xs sm:text-sm"
              >
                <option value="all">All Dates</option>
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="7d">Last 7 Days</option>
                <option value="month">This Month</option>
              </select>
              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                className="h-9 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 text-xs sm:text-sm"
              >
                <option value="all">All Methods</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">POS / Card</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 text-xs sm:text-sm"
              >
                <option value="all">All Statuses</option>
                <option value="completed">Paid / Completed</option>
                <option value="pending">Pending / Credit</option>
                <option value="online">Online Store Orders</option>
              </select>
            </div>

            {/* Channel Summary Pills + View Mode Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100 dark:border-gray-800">
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-lg bg-gray-100 dark:bg-gray-800 px-2.5 py-1 font-medium text-gray-800 dark:text-gray-200">
                  {filteredSales.length} orders · {currencyFormatter.format(summary.volume)}
                </span>
                <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 px-2.5 py-1 font-medium text-emerald-700 dark:text-emerald-300">
                  Cash: {currencyFormatter.format(summary.cash)}
                </span>
                <span className="rounded-lg bg-blue-50 dark:bg-blue-950/30 px-2.5 py-1 font-medium text-blue-700 dark:text-blue-300">
                  Transfer: {currencyFormatter.format(summary.bank)}
                </span>
                <span className="rounded-lg bg-purple-50 dark:bg-purple-950/30 px-2.5 py-1 font-medium text-purple-700 dark:text-purple-300">
                  Card: {currencyFormatter.format(summary.card)}
                </span>
                {summary.outstanding > 0 && (
                  <span className="rounded-lg bg-amber-50 dark:bg-amber-950/30 px-2.5 py-1 font-medium text-amber-700 dark:text-amber-300">
                    Unpaid: {currencyFormatter.format(summary.outstanding)}
                  </span>
                )}
              </div>

              <div className="inline-flex items-center gap-1 bg-gray-100 dark:bg-gray-900 rounded-lg p-0.5">
                <Button
                  variant={viewMode === "cards" ? "default" : "ghost"}
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setViewMode("cards")}
                >
                  <LayoutGrid className="h-3.5 w-3.5 mr-1" />
                  Feed
                </Button>
                <Button
                  variant={viewMode === "table" ? "default" : "ghost"}
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setViewMode("table")}
                >
                  <TableIcon className="h-3.5 w-3.5 mr-1" />
                  Table
                </Button>
              </div>
            </div>
          </div>

          {viewMode === "table" ? (
            <DataTable columns={columns} data={sortedSales} />
          ) : (
            <div className="space-y-2.5">
              {sortedSales.length === 0 ? (
                <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-white/[0.03] py-12 text-center text-sm text-gray-500">
                  No transactions match the current filters.
                </div>
              ) : (
                sortedSales.map((tx) => (
                  <TransactionCard key={tx.id} tx={tx} onOpen={(orderId) => navigate(`/sales/${orderId}`)} />
                ))
              )}
            </div>
          )}
        </>
      )}

      {/* Receipt Preview Modal */}
      {previewProof && (
        <div
          className="fixed inset-0 z-[100000] bg-black/70 flex items-center justify-center p-4"
          onClick={() => setPreviewProof(null)}
        >
          <div
            className="bg-white dark:bg-gray-900 rounded-2xl max-w-lg w-full p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm text-gray-900 dark:text-white">
                Receipt for Order #{previewProof.orderId}
              </h3>
              <button type="button" onClick={() => setPreviewProof(null)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="max-h-[70vh] overflow-auto rounded-lg border border-gray-200 dark:border-gray-800">
              <img src={previewProof.url} alt={`Receipt #${previewProof.orderId}`} className="w-full h-auto object-contain" />
            </div>
          </div>
        </div>
      )}

      <BarcodeScanner open={scanOrderOpen} onScan={handleOrderScan} onClose={() => setScanOrderOpen(false)} />
    </div>
  );
}
