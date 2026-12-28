'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useNavigate } from '@/lib/react-router-compat';
import api, { Customer } from '../../lib/api';
import { formatCurrency, formatTimeAgo } from '../../utils/formatters';
import { toast } from 'react-hot-toast';
import {
  Minus,
  Plus,
  MessageCircle,
  FileText,
  ShoppingBag,
  Package,
  Printer,
  Download,
  Copy,
  Check,
  Building2,
  Edit3,
  ExternalLink,
  Wallet,
  Scale,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Link2,
  Loader2,
} from 'lucide-react';
import { useUser } from '@/context/UserContext';
import { waLink, comeBackSoonMessage, debtReminderMessage } from '@/lib/utils/whatsapp';
import { Button } from '@/components/ui/button';

interface PortfolioSaleItem {
  id: string;
  productId: string;
  productName: string;
  unitLabel: string;
  quantity: number;
  price: number;
  lineTotal: number;
}

interface PortfolioInstallment {
  id: string;
  amount: number;
  paymentMethod: string;
  bankName: string | null;
  bankReference: string | null;
  notes: string | null;
  createdAt: string;
}

interface PortfolioSale {
  id: string;
  orderId: string;
  totalAmount: number;
  amountPaid: number;
  outstandingBalance: number;
  paymentStatus: string;
  paymentMethod: string | null;
  paymentType: string;
  creditDueDate: string | null;
  customerNote: string | null;
  createdAt: string;
  items: PortfolioSaleItem[];
  installments: PortfolioInstallment[];
}

interface StatementRow {
  id: string;
  date: string;
  orderId: string;
  saleId: string;
  type: 'invoice' | 'payment';
  description: string;
  method: string | null;
  debit: number;
  credit: number;
  runningBalance: number;
}

interface TopProduct {
  productId: string;
  name: string;
  category: string;
  unitLabel: string;
  totalQty: number;
  totalSpent: number;
  ordersCount: number;
}

interface CustomerPortfolioData {
  totalBilled: number;
  totalPaid: number;
  outstandingBalance: number;
  unpaidOrdersCount: number;
  totalOrdersCount: number;
  totalWeightKg: number;
  creditApproved: boolean;
  creditLimit: number;
  creditDueDays: number;
  creditAvailable: number;
  aging: {
    current: number;
    days1to30: number;
    days31to60: number;
    days60plus: number;
  };
  topProducts: TopProduct[];
  statementRows: StatementRow[];
}

interface EnrichedCustomer extends Customer {
  creditApproved?: boolean;
  creditLimit?: number;
  creditDueDays?: number;
  outstandingBalance?: number;
  sales?: PortfolioSale[];
}

interface CustomerProfileProps {
  customerId: string;
}

const fmtQty = (n: number) => {
  const rounded = Math.round(n * 1000) / 1000;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
};

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-NG', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

export default function CustomerProfile({ customerId }: CustomerProfileProps) {
  const navigate = useNavigate();
  const { currentShop } = useUser();

  const [customer, setCustomer] = useState<EnrichedCustomer | null>(null);
  const [portfolio, setPortfolio] = useState<CustomerPortfolioData | null>(null);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<'purchases' | 'statement' | 'products'>(() => {
    if (typeof window !== 'undefined') {
      const tab = new URLSearchParams(window.location.search).get('tab');
      if (tab === 'statement' || tab === 'products') return tab;
    }
    return 'purchases';
  });

  const [orderFilter, setOrderFilter] = useState<'all' | 'owing' | 'paid'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [copiedStatement, setCopiedStatement] = useState(false);

  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteData, setInviteData] = useState<{
    inviteUrl: string;
    whatsappMessage: string;
    hasPassword: boolean;
    expiresInDays: number;
  } | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const [adjustDelta, setAdjustDelta] = useState<string>('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  const handleGenerateInvite = async () => {
    setInviteLoading(true);
    try {
      const token = localStorage.getItem('auth_token');
      const shopId = currentShop?.id || localStorage.getItem('current_shop_id') || '';
      const res = await fetch(`/api/customers/${customerId}/invite-link`, {
        method: 'POST',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(shopId ? { 'X-Shop-Id': shopId } : {}),
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create invite link');
      setInviteData(data);
      try {
        await navigator.clipboard.writeText(data.inviteUrl);
        setCopiedInvite(true);
        toast.success('Portal invite link generated & copied!');
        setTimeout(() => setCopiedInvite(false), 3000);
      } catch {
        toast.success('Portal invite link ready below');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to generate portal invite link');
    } finally {
      setInviteLoading(false);
    }
  };

  useEffect(() => {
    loadCustomer();
  }, [customerId]);

  const loadCustomer = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('auth_token');
      const shopId = currentShop?.id || localStorage.getItem('current_shop_id') || '';
      const res = await fetch(`/api/customers/${customerId}`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(shopId ? { 'X-Shop-Id': shopId } : {}),
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load customer');
      setCustomer(data.customer);
      setPortfolio(data.portfolio || null);
    } catch (error) {
      console.error('Load customer error:', error);
      toast.error('Failed to load customer portfolio');
    } finally {
      setLoading(false);
    }
  };

  const applyAdjust = async (direction: 'add' | 'remove') => {
    const magnitude = Math.abs(Math.floor(Number(adjustDelta)));
    if (!Number.isFinite(magnitude) || magnitude === 0) {
      toast.error('Enter a number of points to adjust');
      return;
    }
    const delta = direction === 'add' ? magnitude : -magnitude;
    setAdjusting(true);
    try {
      const res = await api.loyalty.adjustPoints(customerId, delta, adjustReason || undefined);
      setCustomer((prev) =>
        prev
          ? {
              ...prev,
              loyaltyPoint: {
                id: prev.loyaltyPoint?.id || '',
                customerId,
                points: res.points,
                tier: res.tier,
                updatedAt: new Date().toISOString(),
              },
            }
          : prev
      );
      setAdjustDelta('');
      setAdjustReason('');
      toast.success(
        `${direction === 'add' ? 'Added' : 'Removed'} ${magnitude} points — ${res.points.toLocaleString()} total`
      );
    } catch (err: any) {
      toast.error(err?.message || 'Failed to adjust points');
    } finally {
      setAdjusting(false);
    }
  };

  const filteredSales = useMemo(() => {
    const sales = customer?.sales || [];
    return sales.filter((s) => {
      if (orderFilter === 'owing' && s.outstandingBalance <= 0.01) return false;
      if (orderFilter === 'paid' && s.outstandingBalance > 0.01) return false;
      if (fromDate && s.createdAt.slice(0, 10) < fromDate) return false;
      if (toDate && s.createdAt.slice(0, 10) > toDate) return false;
      return true;
    });
  }, [customer?.sales, orderFilter, fromDate, toDate]);

  const filteredStatementRows = useMemo(() => {
    const rows = portfolio?.statementRows || [];
    return rows.filter((r) => {
      const d = r.date.slice(0, 10);
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
      return true;
    });
  }, [portfolio?.statementRows, fromDate, toDate]);

  const statementPeriodTotals = useMemo(() => {
    const debit = filteredStatementRows.reduce((s, r) => s + r.debit, 0);
    const credit = filteredStatementRows.reduce((s, r) => s + r.credit, 0);
    const closing =
      filteredStatementRows.length > 0
        ? filteredStatementRows[filteredStatementRows.length - 1].runningBalance
        : portfolio?.outstandingBalance || 0;
    return { debit, credit, closing };
  }, [filteredStatementRows, portfolio?.outstandingBalance]);

  const exportStatementCsv = () => {
    if (!customer || !portfolio) return;
    const rows = [
      ['Date', 'Order Ref', 'Type', 'Description', 'Payment Channel', 'Debit / Billed (NGN)', 'Credit / Paid (NGN)', 'Running Balance (NGN)'],
      ...filteredStatementRows.map((r) => [
        r.date.slice(0, 10),
        r.orderId,
        r.type === 'invoice' ? 'Invoice' : 'Payment',
        r.description,
        r.method || '',
        r.debit > 0 ? r.debit.toFixed(2) : '',
        r.credit > 0 ? r.credit.toFixed(2) : '',
        r.runningBalance.toFixed(2),
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `statement-${customer.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Statement CSV downloaded');
  };

  const copyWhatsAppStatement = async () => {
    if (!customer || !portfolio) return;
    const periodLabel = fromDate || toDate ? `${fromDate || 'Start'} to ${toDate || 'Today'}` : 'All Time';
    const recentLines = filteredStatementRows.slice(-8).map((r) => {
      const sign = r.type === 'invoice' ? `Billed ${formatCurrency(r.debit)}` : `Paid ${formatCurrency(r.credit)}`;
      return `• ${fmtDate(r.date)} | #${r.orderId} | ${sign} | Bal: ${formatCurrency(r.runningBalance)}`;
    });

    const text = [
      `*STATEMENT OF ACCOUNT*`,
      `${currentShop?.name || 'Supashop'}`,
      `Account: *${customer.name}*`,
      `Period: ${periodLabel}`,
      `────────────────────`,
      `Total Billed: ${formatCurrency(statementPeriodTotals.debit)}`,
      `Total Paid: ${formatCurrency(statementPeriodTotals.credit)}`,
      `*Balance Owing: ${formatCurrency(portfolio.outstandingBalance)}*`,
      ...(recentLines.length > 0 ? ['', '*Recent Activity:*', ...recentLines] : []),
      '',
      portfolio.outstandingBalance > 0
        ? 'Please share payment receipt once settled. Thank you!'
        : 'Account is fully paid up. Thank you for your business!',
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopiedStatement(true);
      toast.success('Statement copied for WhatsApp');
      setTimeout(() => setCopiedStatement(false), 2500);
    } catch {
      toast.error('Unable to copy to clipboard');
    }
  };

  const handlePrintStatement = () => {
    setActiveTab('statement');
    setTimeout(() => window.print(), 150);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500 dark:text-gray-400">Company / customer not found</p>
      </div>
    );
  }

  const outstanding = portfolio?.outstandingBalance ?? Number(customer.outstandingBalance || 0);
  const totalBilled = portfolio?.totalBilled ?? Number(customer.totalSpent || 0);
  const totalPaid = portfolio?.totalPaid ?? Math.max(0, totalBilled - outstanding);
  const totalOrders = portfolio?.totalOrdersCount ?? customer.visitCount;
  const creditLimit = portfolio?.creditLimit ?? Number(customer.creditLimit || 0);
  const creditUsedPct = creditLimit > 0 ? Math.min(100, Math.round((outstanding / creditLimit) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* Header Portfolio Card */}
      <div className="bg-white dark:bg-gray-900 shadow-xs rounded-2xl border border-gray-200 dark:border-gray-800 p-5 sm:p-6 print:border-0 print:shadow-none print:p-0">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="h-14 w-14 sm:h-16 sm:w-16 shrink-0 rounded-2xl bg-brand-50 dark:bg-brand-500/15 border border-brand-100 dark:border-brand-500/20 flex items-center justify-center">
              <Building2 className="h-7 w-7 text-brand-600 dark:text-brand-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
                  {customer.name}
                </h1>
                {outstanding > 0.01 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/25">
                    <AlertTriangle className="h-3 w-3" />
                    Owing {formatCurrency(outstanding)}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/25">
                    <CheckCircle2 className="h-3 w-3" />
                    All Clear
                  </span>
                )}
                {portfolio?.creditApproved && (
                  <span className="inline-flex rounded-full bg-blue-50 dark:bg-blue-500/15 px-2.5 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-300">
                    Credit Account · {portfolio.creditDueDays}d terms
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-gray-500 dark:text-gray-400">
                {customer.phone && (
                  <a href={`tel:${customer.phone}`} className="hover:text-brand-600 dark:hover:text-brand-400">
                    {customer.phone}
                  </a>
                )}
                {customer.email && <span>{customer.email}</span>}
                {customer.address && <span>{customer.address}</span>}
              </div>

              {customer.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {customer.tags.map((tag) => (
                    <span
                      key={tag}
                      className="text-[11px] font-medium px-2 py-0.5 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 rounded-md"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Button
              variant="outline"
              size="sm"
              onClick={handleGenerateInvite}
              disabled={inviteLoading}
              className="gap-1.5 text-xs border-indigo-200 bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
            >
              {inviteLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Link2 className="h-3.5 w-3.5" />
              )}
              Portal Invite Link
            </Button>
            <Button variant="outline" size="sm" onClick={copyWhatsAppStatement} className="gap-1.5 text-xs">
              {copiedStatement ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedStatement ? 'Copied' : 'Copy Statement'}
            </Button>
            <Button variant="outline" size="sm" onClick={exportStatementCsv} className="gap-1.5 text-xs">
              <Download className="h-3.5 w-3.5" />
              CSV
            </Button>
            <Button variant="outline" size="sm" onClick={handlePrintStatement} className="gap-1.5 text-xs">
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </Button>
            {customer.phone && (() => {
              const href =
                outstanding > 0
                  ? waLink(
                      customer.phone,
                      debtReminderMessage({
                        shopName: currentShop?.name || 'our shop',
                        customerName: customer.name,
                        outstandingBalance: outstanding,
                      })
                    )
                  : waLink(
                      customer.phone,
                      comeBackSoonMessage({
                        shopName: currentShop?.name || 'our shop',
                        customerName: customer.name,
                      })
                    );
              if (!href) return null;
              return (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </a>
              );
            })()}
            <Button size="sm" onClick={() => navigate(`/customers/${customerId}/edit`)} className="gap-1.5 text-xs">
              <Edit3 className="h-3.5 w-3.5" />
              Edit
            </Button>
          </div>
        </div>

        {/* Inline Storefront Portal Invite Share Panel */}
        {inviteData && (
          <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 print:hidden">
            <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-500/25 bg-indigo-50/50 dark:bg-indigo-950/25 p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                  Client Storefront Invite Link (valid {inviteData.expiresInDays} days)
                  {inviteData.hasPassword ? ' · Password reset link' : ' · First-time activation'}
                </p>
                <p className="mt-1 text-xs font-mono text-gray-600 dark:text-gray-300 truncate bg-white dark:bg-gray-900 rounded-lg border border-indigo-100 dark:border-indigo-500/20 px-2.5 py-1.5">
                  {inviteData.inviteUrl}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs gap-1.5"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(inviteData.inviteUrl);
                      setCopiedInvite(true);
                      toast.success('Invite link copied');
                      setTimeout(() => setCopiedInvite(false), 2500);
                    } catch {
                      toast.error('Failed to copy');
                    }
                  }}
                >
                  {copiedInvite ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedInvite ? 'Copied' : 'Copy Link'}
                </Button>
                {(() => {
                  const waInviteHref = customer.phone
                    ? waLink(customer.phone, inviteData.whatsappMessage)
                    : `https://wa.me/?text=${encodeURIComponent(inviteData.whatsappMessage)}`;
                  if (!waInviteHref) return null;
                  return (
                    <a
                      href={waInviteHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Send Invite on WhatsApp
                    </a>
                  );
                })()}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Portfolio Financial KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-4">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Total Purchased</p>
          <p className="text-xl font-bold text-gray-900 dark:text-white mt-1 tabular-nums">
            {formatCurrency(totalBilled)}
          </p>
          <p className="text-xs text-gray-400 mt-0.5">{totalOrders} order{totalOrders === 1 ? '' : 's'}</p>
        </div>

        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-4">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Total Paid</p>
          <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {formatCurrency(totalPaid)}
          </p>
          <p className="text-xs text-gray-400 mt-0.5">
            {totalBilled > 0 ? `${Math.round((totalPaid / totalBilled) * 100)}% settled` : 'No invoices yet'}
          </p>
        </div>

        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-4">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Balance Owing</p>
          <p
            className={`text-xl font-bold mt-1 tabular-nums ${
              outstanding > 0.01 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatCurrency(outstanding)}
          </p>
          <p className="text-xs text-gray-400 mt-0.5">
            {portfolio?.unpaidOrdersCount
              ? `${portfolio.unpaidOrdersCount} unpaid invoice${portfolio.unpaidOrdersCount === 1 ? '' : 's'}`
              : 'Account balanced'}
          </p>
        </div>

        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-4">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400 flex items-center gap-1">
            <Scale className="h-3.5 w-3.5 text-brand-500" />
            Total Supplied
          </p>
          <p className="text-xl font-bold text-gray-900 dark:text-white mt-1 tabular-nums">
            {portfolio && portfolio.totalWeightKg > 0
              ? `${fmtQty(portfolio.totalWeightKg)} kg`
              : `${totalOrders} orders`}
          </p>
          <p className="text-xs text-gray-400 mt-0.5">
            Avg {formatCurrency(totalOrders > 0 ? totalBilled / totalOrders : 0)} / order
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-4">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400 flex items-center gap-1">
            <Wallet className="h-3.5 w-3.5 text-indigo-500" />
            Credit Limit
          </p>
          <p className="text-xl font-bold text-gray-900 dark:text-white mt-1 tabular-nums">
            {creditLimit > 0 ? formatCurrency(creditLimit) : 'Not set'}
          </p>
          {creditLimit > 0 ? (
            <div className="mt-1.5">
              <div className="h-1.5 w-full rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    creditUsedPct >= 90 ? 'bg-rose-500' : creditUsedPct >= 70 ? 'bg-amber-500' : 'bg-brand-500'
                  }`}
                  style={{ width: `${creditUsedPct}%` }}
                />
              </div>
              <p className="text-[11px] text-gray-400 mt-1">
                {formatCurrency(portfolio?.creditAvailable || 0)} available
              </p>
            </div>
          ) : (
            <p className="text-xs text-gray-400 mt-0.5">
              Last order: {customer.lastVisit ? formatTimeAgo(customer.lastVisit) : 'Never'}
            </p>
          )}
        </div>
      </div>

      {/* Tabs + Date Range Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
        <div className="inline-flex rounded-xl bg-gray-100 dark:bg-gray-900 p-1 border border-gray-200 dark:border-gray-800 text-xs sm:text-sm font-medium">
          <button
            type="button"
            onClick={() => setActiveTab('purchases')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg transition ${
              activeTab === 'purchases'
                ? 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-xs'
                : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
            }`}
          >
            <ShoppingBag className="h-4 w-4" />
            Purchases ({customer.sales?.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('statement')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg transition ${
              activeTab === 'statement'
                ? 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-xs'
                : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
            }`}
          >
            <FileText className="h-4 w-4" />
            Statement of Account
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('products')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg transition ${
              activeTab === 'products'
                ? 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-xs'
                : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
            }`}
          >
            <Package className="h-4 w-4" />
            Products &amp; Info
          </button>
        </div>

        {(activeTab === 'purchases' || activeTab === 'statement') && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Calendar className="h-4 w-4 text-gray-400 hidden sm:block" />
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 px-2.5 py-1.5 text-gray-700 dark:text-gray-200"
              aria-label="From date"
            />
            <span className="text-gray-400">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 px-2.5 py-1.5 text-gray-700 dark:text-gray-200"
              aria-label="To date"
            />
            {(fromDate || toDate) && (
              <button
                type="button"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                }}
                className="text-brand-600 hover:underline px-1"
              >
                Clear
              </button>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: PURCHASES & ORDERS HISTORY */}
      {activeTab === 'purchases' && (
        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-gray-100 dark:border-gray-800">
            <div>
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                Purchase &amp; Delivery History
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Every order, meat cut / kg quantity supplied, and payment status for {customer.name}.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg bg-gray-100 dark:bg-gray-800 p-0.5 text-xs">
                {(['all', 'owing', 'paid'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setOrderFilter(f)}
                    className={`px-2.5 py-1 rounded-md capitalize ${
                      orderFilter === f
                        ? 'bg-white dark:bg-gray-900 font-semibold text-gray-900 dark:text-white shadow-xs'
                        : 'text-gray-500'
                    }`}
                  >
                    {f === 'owing' ? 'Owing' : f}
                  </button>
                ))}
              </div>
              {outstanding > 0.01 && (
                <Link
                  href="/dashboard/debtors"
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  Record Payment
                </Link>
              )}
            </div>
          </div>

          {filteredSales.length === 0 ? (
            <div className="py-14 text-center text-sm text-gray-500 dark:text-gray-400">
              No orders match this filter yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 dark:bg-gray-800/60 text-xs uppercase text-gray-500 dark:text-gray-400">
                  <tr>
                    <th className="text-left px-4 py-3">Date &amp; Order #</th>
                    <th className="text-left px-4 py-3">Items Supplied</th>
                    <th className="text-right px-4 py-3">Total</th>
                    <th className="text-right px-4 py-3">Paid</th>
                    <th className="text-right px-4 py-3">Balance</th>
                    <th className="text-center px-4 py-3">Status</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {filteredSales.map((sale) => {
                    const isOwing = sale.outstandingBalance > 0.01;
                    return (
                      <tr key={sale.id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="font-semibold text-gray-900 dark:text-white">#{sale.orderId}</div>
                          <div className="text-xs text-gray-500">{fmtDate(sale.createdAt)}</div>
                        </td>
                        <td className="px-4 py-3.5 max-w-md">
                          {sale.items.length > 0 ? (
                            <div className="space-y-0.5">
                              {sale.items.map((item) => (
                                <div key={item.id} className="text-xs text-gray-700 dark:text-gray-300">
                                  <span className="font-medium">{item.productName}</span>{' '}
                                  <span className="text-gray-500">
                                    · {fmtQty(item.quantity)} {item.unitLabel} × {formatCurrency(item.price)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-gray-500 italic">
                              {sale.customerNote || 'Opening balance / ledger invoice'}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right font-medium text-gray-900 dark:text-white tabular-nums whitespace-nowrap">
                          {formatCurrency(sale.totalAmount)}
                        </td>
                        <td className="px-4 py-3.5 text-right text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                          {formatCurrency(sale.amountPaid)}
                        </td>
                        <td
                          className={`px-4 py-3.5 text-right font-semibold tabular-nums whitespace-nowrap ${
                            isOwing ? 'text-rose-600 dark:text-rose-400' : 'text-gray-400'
                          }`}
                        >
                          {isOwing ? formatCurrency(sale.outstandingBalance) : '₦0'}
                        </td>
                        <td className="px-4 py-3.5 text-center whitespace-nowrap">
                          {!isOwing ? (
                            <span className="inline-flex rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                              Paid
                            </span>
                          ) : sale.amountPaid > 0 ? (
                            <span className="inline-flex rounded-full bg-amber-50 dark:bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                              Partial
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-rose-50 dark:bg-rose-500/15 px-2.5 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                              Unpaid
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <Link
                            href={`/sales/${sale.orderId}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline dark:text-brand-400"
                          >
                            Invoice <ExternalLink className="h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FULL STATEMENT OF ACCOUNT (RUNNING BALANCE LEDGER) */}
      {activeTab === 'statement' && portfolio && (
        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 overflow-hidden print:border-0">
          {/* Statement Header */}
          <div className="px-6 py-5 border-b border-gray-200 dark:border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                Statement of Account
              </p>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white mt-0.5">
                {customer.name}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Issued by {currentShop?.name || 'Supashop'} ·{' '}
                {fromDate || toDate ? `${fromDate || 'Beginning'} to ${toDate || 'Today'}` : 'Complete Account History'}
              </p>
            </div>
            <div className="flex flex-wrap gap-4 text-right">
              <div>
                <p className="text-[11px] uppercase text-gray-400">Period Billed</p>
                <p className="text-sm font-bold text-gray-900 dark:text-white tabular-nums">
                  {formatCurrency(statementPeriodTotals.debit)}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase text-gray-400">Period Paid</p>
                <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {formatCurrency(statementPeriodTotals.credit)}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase text-gray-400">Closing Balance</p>
                <p
                  className={`text-sm font-bold tabular-nums ${
                    statementPeriodTotals.closing > 0.01
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {formatCurrency(statementPeriodTotals.closing)}
                </p>
              </div>
            </div>
          </div>

          {/* Aging Breakdown Bar (shown when owing > 0) */}
          {portfolio.outstandingBalance > 0.01 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-6 py-3.5 bg-gray-50/80 dark:bg-gray-800/40 border-b border-gray-200 dark:border-gray-800 text-xs">
              <div>
                <span className="text-gray-500">Current (Not Overdue)</span>
                <p className="font-semibold text-gray-900 dark:text-white mt-0.5 tabular-nums">
                  {formatCurrency(portfolio.aging.current)}
                </p>
              </div>
              <div>
                <span className="text-gray-500">1 – 30 Days Overdue</span>
                <p className="font-semibold text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
                  {formatCurrency(portfolio.aging.days1to30)}
                </p>
              </div>
              <div>
                <span className="text-gray-500">31 – 60 Days Overdue</span>
                <p className="font-semibold text-orange-600 dark:text-orange-400 mt-0.5 tabular-nums">
                  {formatCurrency(portfolio.aging.days31to60)}
                </p>
              </div>
              <div>
                <span className="text-gray-500">60+ Days Overdue</span>
                <p className="font-semibold text-rose-600 dark:text-rose-400 mt-0.5 tabular-nums">
                  {formatCurrency(portfolio.aging.days60plus)}
                </p>
              </div>
            </div>
          )}

          {/* Running Balance Ledger Table */}
          {filteredStatementRows.length === 0 ? (
            <div className="py-14 text-center text-sm text-gray-500 dark:text-gray-400">
              No transactions recorded for this period.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 dark:bg-gray-800/60 text-xs uppercase text-gray-500 dark:text-gray-400">
                  <tr>
                    <th className="text-left px-4 py-3">Date</th>
                    <th className="text-left px-4 py-3">Ref</th>
                    <th className="text-left px-4 py-3">Description</th>
                    <th className="text-right px-4 py-3">Debit (Billed)</th>
                    <th className="text-right px-4 py-3">Credit (Paid)</th>
                    <th className="text-right px-4 py-3">Running Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {filteredStatementRows.map((row) => (
                    <tr key={row.id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-600 dark:text-gray-300">
                        {fmtDate(row.date)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs font-medium text-gray-900 dark:text-white">
                        #{row.orderId}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-700 dark:text-gray-300">
                        {row.description}
                        {row.type === 'payment' && row.method && (
                          <span className="ml-2 inline-flex rounded bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 text-[10px] uppercase text-gray-500">
                            {row.method.replace('_', ' ')}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-gray-900 dark:text-white">
                        {row.debit > 0 ? formatCurrency(row.debit) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-emerald-600 dark:text-emerald-400 font-medium">
                        {row.credit > 0 ? formatCurrency(row.credit) : '—'}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap ${
                          row.runningBalance > 0.01
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-gray-900 dark:text-white'
                        }`}
                      >
                        {formatCurrency(row.runningBalance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PRODUCTS BOUGHT & PROFILE DETAILS */}
      {activeTab === 'products' && (
        <div className="space-y-6">
          {/* Top Products / Meat Cuts Bought */}
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                Products &amp; Cuts Purchased
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Breakdown of total volume (kg / units) and spend per item for {customer.name}.
              </p>
            </div>
            {!portfolio || portfolio.topProducts.length === 0 ? (
              <div className="py-12 text-center text-sm text-gray-500">
                No product line items recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 dark:bg-gray-800/60 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="text-left px-4 py-3">Product / Cut</th>
                      <th className="text-left px-4 py-3">Category</th>
                      <th className="text-right px-4 py-3">Total Quantity</th>
                      <th className="text-right px-4 py-3">Orders</th>
                      <th className="text-right px-4 py-3">Total Spend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {portfolio.topProducts.map((prod) => (
                      <tr key={prod.productId}>
                        <td className="px-4 py-3 font-medium text-gray-900 dark:text-white">
                          {prod.name}
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-500">{prod.category}</td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-gray-900 dark:text-white">
                          {fmtQty(prod.totalQty)} {prod.unitLabel}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-gray-600 dark:text-gray-300">
                          {prod.ordersCount}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-gray-900 dark:text-white">
                          {formatCurrency(prod.totalSpent)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Contact & Account Details */}
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-6 space-y-4">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                Contact &amp; Account Information
              </h2>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs font-medium text-gray-500">Phone</dt>
                  <dd className="mt-1 text-gray-900 dark:text-white">{customer.phone || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-gray-500">Email</dt>
                  <dd className="mt-1 text-gray-900 dark:text-white">{customer.email || '—'}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium text-gray-500">Address</dt>
                  <dd className="mt-1 text-gray-900 dark:text-white">{customer.address || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-gray-500">Client Since</dt>
                  <dd className="mt-1 text-gray-900 dark:text-white">{formatTimeAgo(customer.createdAt)}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-gray-500">Last Activity</dt>
                  <dd className="mt-1 text-gray-900 dark:text-white">
                    {customer.lastVisit ? formatTimeAgo(customer.lastVisit) : 'No orders yet'}
                  </dd>
                </div>
              </dl>
              {customer.notes && (
                <div className="pt-3 border-t border-gray-100 dark:border-gray-800">
                  <p className="text-xs font-medium text-gray-500 mb-1">Notes</p>
                  <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap">{customer.notes}</p>
                </div>
              )}
            </div>

            {/* Loyalty Points Management */}
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-6">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white mb-1">
                Loyalty Points
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
                Current balance:{' '}
                <span className="font-semibold text-gray-900 dark:text-white">
                  {(customer.loyaltyPoint?.points ?? 0).toLocaleString()} points
                </span>
                {customer.loyaltyPoint?.tier && (
                  <> · <span className="uppercase font-medium">{customer.loyaltyPoint.tier}</span></>
                )}
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="number"
                  min={0}
                  value={adjustDelta}
                  onChange={(e) => setAdjustDelta(e.target.value)}
                  placeholder="Points"
                  disabled={adjusting}
                  className="w-full sm:w-28 px-3 py-2 text-sm border border-gray-200 dark:border-gray-800 rounded-lg bg-white dark:bg-gray-950 text-gray-800 dark:text-white disabled:opacity-50"
                />
                <input
                  type="text"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="Reason (optional)"
                  disabled={adjusting}
                  className="flex-1 px-3 py-2 text-sm border border-gray-200 dark:border-gray-800 rounded-lg bg-white dark:bg-gray-950 text-gray-800 dark:text-white disabled:opacity-50"
                />
              </div>
              <div className="flex gap-2 mt-3">
                <button
                  type="button"
                  onClick={() => applyAdjust('add')}
                  disabled={adjusting}
                  className="inline-flex items-center px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30 rounded-lg hover:bg-emerald-100 disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Add Points
                </button>
                <button
                  type="button"
                  onClick={() => applyAdjust('remove')}
                  disabled={adjusting}
                  className="inline-flex items-center px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-900/30 rounded-lg hover:bg-rose-100 disabled:opacity-50"
                >
                  <Minus className="w-3.5 h-3.5 mr-1" />
                  Remove Points
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
