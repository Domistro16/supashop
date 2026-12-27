'use client';

import { useEffect, useState } from 'react';
import { X, Loader2, Printer, Copy, Check, MessageCircle, FileText } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useUser } from '@/context/UserContext';
import { Button } from '@/components/ui/button';
import { waLink } from '@/lib/utils/whatsapp';

interface StatementSale {
  id: string;
  orderId: string;
  totalAmount: string | number;
  amountPaid: string | number;
  outstandingBalance: string | number;
  paymentStatus: string;
  creditDueDate: string | null;
  createdAt: string;
  installments: Array<{
    id: string;
    amount: string | number;
    paymentMethod: string;
    createdAt: string;
  }>;
}

interface StatementResponse {
  customer: {
    id: string;
    name: string;
    phone: string | null;
    creditLimit: number;
    creditDueDays: number;
    sales: StatementSale[];
  };
  aging: {
    current: number;
    days1to30: number;
    days31to60: number;
    days60plus: number;
  };
  outstandingBalance: number;
}

const fmt = (n: number) =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n);

const fmtDate = (d?: string | null) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' });
};

export default function CompanyStatementModal({
  customerId,
  onClose,
}: {
  customerId: string;
  onClose: () => void;
}) {
  const { currentShop } = useUser();
  const [data, setData] = useState<StatementResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const token = localStorage.getItem('auth_token');
        const shopId = currentShop?.id || localStorage.getItem('current_shop_id') || '';
        const res = await fetch(`/api/customers/${customerId}/statement`, {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(shopId ? { 'X-Shop-Id': shopId } : {}),
          },
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Failed to load statement');
        if (active) setData(json);
      } catch (err: any) {
        toast.error(err?.message || 'Failed to load company statement');
        onClose();
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [customerId, currentShop?.id, onClose]);

  const buildTextStatement = () => {
    if (!data) return '';
    const shopName = currentShop?.name || 'Supashop';
    const lines = [
      `*STATEMENT OF ACCOUNT — ${shopName}*`,
      `Account: *${data.customer.name}*`,
      `Date: ${new Date().toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' })}`,
      ``,
      `*Total Outstanding Balance: ${fmt(data.outstandingBalance)}*`,
      ``,
      `*Unpaid Invoices (${data.customer.sales.length}):*`,
      ...data.customer.sales.map(
        (s) =>
          `• #${s.orderId} (${fmtDate(s.createdAt)}): Billed ${fmt(Number(s.totalAmount))} | Paid ${fmt(Number(s.amountPaid))} | *Due ${fmt(Number(s.outstandingBalance))}*`
      ),
      ``,
      `Kindly arrange settlement and share payment proof for prompt reconciliation. Thank you for your business.`,
    ];
    return lines.join('\n');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildTextStatement());
      setCopied(true);
      toast.success('Statement copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Unable to copy');
    }
  };

  const whatsappHref = data?.customer.phone ? waLink(data.customer.phone, buildTextStatement()) : null;

  return (
    <div
      className="fixed inset-0 z-[100000] bg-black/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 max-w-3xl w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 dark:border-gray-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                Company Statement of Account
              </h2>
              <p className="text-xs text-gray-500">
                {currentShop?.name || 'Supashop'} · Generated {fmtDate(new Date().toISOString())}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600 no-print">
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading || !data ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gray-50 dark:bg-gray-800/50 p-4">
              <div>
                <p className="text-xs uppercase text-gray-500">Bill To</p>
                <p className="text-base font-bold text-gray-900 dark:text-white">{data.customer.name}</p>
                {data.customer.phone && <p className="text-xs text-gray-500">{data.customer.phone}</p>}
              </div>
              <div className="text-left sm:text-right">
                <p className="text-xs uppercase text-gray-500">Total Balance Due</p>
                <p className="text-2xl font-bold text-rose-600 dark:text-rose-400">
                  {fmt(data.outstandingBalance)}
                </p>
                {data.customer.creditLimit > 0 && (
                  <p className="text-[11px] text-gray-500">
                    Credit limit: {fmt(data.customer.creditLimit)} · Net {data.customer.creditDueDays}d
                  </p>
                )}
              </div>
            </div>

            {/* Aging Buckets */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="rounded-lg border border-gray-200 dark:border-gray-800 p-2.5">
                <p className="text-[11px] text-gray-500">Current</p>
                <p className="font-bold text-sm mt-0.5">{fmt(data.aging.current)}</p>
              </div>
              <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 p-2.5">
                <p className="text-[11px] text-amber-700 dark:text-amber-300">1–30d Overdue</p>
                <p className="font-bold text-sm mt-0.5">{fmt(data.aging.days1to30)}</p>
              </div>
              <div className="rounded-lg border border-orange-200 dark:border-orange-900/50 bg-orange-50/50 dark:bg-orange-950/20 p-2.5">
                <p className="text-[11px] text-orange-700 dark:text-orange-300">31–60d Overdue</p>
                <p className="font-bold text-sm mt-0.5">{fmt(data.aging.days31to60)}</p>
              </div>
              <div className="rounded-lg border border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 p-2.5">
                <p className="text-[11px] text-rose-700 dark:text-rose-300">60+d Overdue</p>
                <p className="font-bold text-sm mt-0.5">{fmt(data.aging.days60plus)}</p>
              </div>
            </div>

            {/* Unpaid Invoices */}
            <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="text-left p-2.5">Order / Invoice</th>
                    <th className="text-left p-2.5">Supply Date</th>
                    <th className="text-right p-2.5">Billed</th>
                    <th className="text-right p-2.5">Paid</th>
                    <th className="text-right p-2.5">Balance Due</th>
                  </tr>
                </thead>
                <tbody>
                  {data.customer.sales.map((s) => (
                    <tr key={s.id} className="border-t border-gray-100 dark:border-gray-800">
                      <td className="p-2.5 font-semibold text-gray-900 dark:text-white">#{s.orderId}</td>
                      <td className="p-2.5 text-xs text-gray-500">{fmtDate(s.createdAt)}</td>
                      <td className="p-2.5 text-right">{fmt(Number(s.totalAmount))}</td>
                      <td className="p-2.5 text-right text-emerald-600">{fmt(Number(s.amountPaid))}</td>
                      <td className="p-2.5 text-right font-bold text-rose-600">
                        {fmt(Number(s.outstandingBalance))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-gray-100 dark:border-gray-800 no-print">
              <Button variant="outline" size="sm" onClick={handleCopy} className="gap-1.5">
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied' : 'Copy Text'}
              </Button>
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <MessageCircle className="w-4 h-4" />
                  Send via WhatsApp
                </a>
              )}
              <Button size="sm" onClick={() => window.print()} className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5">
                <Printer className="w-4 h-4" />
                Print / Save PDF
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
