'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  Landmark,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Flag,
  Trash2,
  Download,
  Loader2,
  Link2,
  Unlink,
  PlusCircle,
  Ban,
  FileSpreadsheet,
  ShieldAlert,
} from 'lucide-react';
import { useUser } from '@/context/UserContext';
import { Link } from '@/lib/react-router-compat';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface StatementLine {
  id: string;
  transactionDate: string;
  description: string;
  reference?: string | null;
  direction: 'credit' | 'debit';
  amount: string | number;
  balance?: string | number | null;
  matchStatus: 'matched' | 'unmatched' | 'ignored' | 'flagged' | 'expense_logged';
  matchedEntityType?: string | null;
  matchedEntityId?: string | null;
  matchConfidence?: number | null;
  matchNote?: string | null;
}

interface StatementUpload {
  id: string;
  bankName?: string | null;
  accountNumber?: string | null;
  fileName: string;
  periodStart?: string | null;
  periodEnd?: string | null;
  totalCredits: string | number;
  totalDebits: string | number;
  matchedCount: number;
  unmatchedCount: number;
  status: string;
  createdAt: string;
  uploadedBy?: { id: string; name: string } | null;
  lines?: StatementLine[];
  _count?: { lines: number };
}

interface MissingInBankItem {
  entityType: 'installment' | 'sale';
  entityId: string;
  orderId: string;
  date: string;
  amount: number;
  paymentMethod: string;
  customerName: string;
  reference: string | null;
}

interface UnmatchedExpenseItem {
  entityType: 'expense';
  entityId: string;
  date: string;
  amount: number;
  category: string;
  reference: string | null;
}

interface WorkspaceData {
  upload: StatementUpload & { lines: StatementLine[] };
  missingInBank: MissingInBankItem[];
  unmatchedExpenses: UnmatchedExpenseItem[];
}

const BANKS = [
  'GTBank',
  'Access Bank',
  'Zenith Bank',
  'FirstBank',
  'UBA',
  'Moniepoint',
  'OPay',
  'Kuda Bank',
  'Palmpay',
  'Wema / ALAT',
  'Providus Bank',
  'Fidelity Bank',
  'Other Bank',
];

const EXPENSE_CATEGORIES = [
  'Bank Charges',
  'Transport',
  'Utilities',
  'Fuel / Generator',
  'Rent',
  'Salaries',
  'Supplies',
  'Repairs',
  'Marketing',
  'Other',
];

const fmt = (n: number) =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n);

const fmtDate = (d?: string | null) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' });
};

function guessExpenseCategory(description: string): string {
  const lower = description.toLowerCase();
  if (/sms|charge|vat|levy|stamp|fee|comm|nibss|nip fee|card maint/.test(lower)) return 'Bank Charges';
  if (/fuel|diesel|petrol|filling|totalenergies|mobil|oando/.test(lower)) return 'Fuel / Generator';
  if (/phcn|ikeja|eko elec|aedc|power|water|internet|mtn|airtel|glo|starlink/.test(lower)) return 'Utilities';
  if (/rent|lease/.test(lower)) return 'Rent';
  if (/salary|wage|payroll/.test(lower)) return 'Salaries';
  if (/bolt|uber|gokada|kwik|dispatch|delivery|transport/.test(lower)) return 'Transport';
  return 'Other';
}

export default function BankStatementReconciliation() {
  const { currentShop } = useUser();
  const [uploads, setUploads] = useState<StatementUpload[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  // Upload form
  const [bankName, setBankName] = useState('GTBank');
  const [accountNumber, setAccountNumber] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Filter & inline action states
  const [tab, setTab] = useState<'all' | 'unmatched' | 'matched' | 'flagged' | 'missing'>('all');
  const [search, setSearch] = useState('');
  const [busyLineId, setBusyLineId] = useState<string | null>(null);
  const [matchPickerLineId, setMatchPickerLineId] = useState<string | null>(null);
  const [expenseModalLine, setExpenseModalLine] = useState<StatementLine | null>(null);
  const [expenseCategory, setExpenseCategory] = useState('Bank Charges');
  const [expenseNote, setExpenseNote] = useState('');

  const authHeaders = useCallback(() => {
    const token = localStorage.getItem('auth_token');
    const shopId = currentShop?.id || localStorage.getItem('current_shop_id') || '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(shopId ? { 'X-Shop-Id': shopId } : {}),
    };
  }, [currentShop?.id]);

  const loadUploads = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await fetch('/api/bank-reconciliation/uploads', { headers: authHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load statements');
      const list: StatementUpload[] = data.uploads || [];
      setUploads(list);
      if (list.length > 0 && !activeId) {
        setActiveId(list[0].id);
      } else if (list.length === 0) {
        setActiveId(null);
        setWorkspace(null);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load bank statements');
    } finally {
      setLoadingList(false);
    }
  }, [authHeaders, activeId]);

  const loadWorkspace = useCallback(
    async (id: string) => {
      setLoadingWorkspace(true);
      try {
        const res = await fetch(`/api/bank-reconciliation/uploads/${id}`, { headers: authHeaders() });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load statement details');
        setWorkspace(data);
      } catch (err: any) {
        toast.error(err?.message || 'Failed to load statement');
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [authHeaders]
  );

  useEffect(() => {
    setActiveId(null);
    setWorkspace(null);
    loadUploads();
  }, [currentShop?.id]);

  useEffect(() => {
    if (activeId) {
      loadWorkspace(activeId);
    }
  }, [activeId, loadWorkspace]);

  const handleFileUpload = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try {
      const csvText = await file.text();
      const res = await fetch('/api/bank-reconciliation/uploads', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          csvText,
          fileName: file.name,
          bankName,
          accountNumber: accountNumber.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to parse bank statement');

      toast.success(
        `Parsed ${data.upload.lines.length} transactions — auto-matched ${data.upload.matchedCount}!`
      );
      setWorkspace(data);
      setActiveId(data.upload.id);
      loadUploads();
    } catch (err: any) {
      toast.error(err?.message || 'Could not process statement file');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const downloadSampleCsv = () => {
    const today = new Date().toISOString().slice(0, 10);
    const sample = [
      'Date,Description,Reference,Debit,Credit,Balance',
      `${today},NIP CR FROM CHIDI OKAFOR / ORDER PAYMENT,NIP-882910,,25000,425000`,
      `${today},POS SETTLEMENT MONIEPOINT BATCH 1,POS-99120,,18500,443500`,
      `${today},SMS ALERT CHARGE FOR MONTH,CHG-001,120,,443380`,
      `${today},ELECTRONIC MONEY TRANSFER LEVY,EMTL-002,50,,443330`,
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample-nigerian-bank-statement.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const runLineAction = async (payload: Record<string, any>, successMsg: string) => {
    setBusyLineId(payload.lineId);
    try {
      const res = await fetch('/api/bank-reconciliation/match', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Action failed');
      setWorkspace(data);
      setUploads((prev) =>
        prev.map((u) => (u.id === data.upload.id ? { ...u, ...data.upload } : u))
      );
      setMatchPickerLineId(null);
      setExpenseModalLine(null);
      toast.success(successMsg);
    } catch (err: any) {
      toast.error(err?.message || 'Action failed');
    } finally {
      setBusyLineId(null);
    }
  };

  const handleDeleteUpload = async (id: string) => {
    if (!confirm('Delete this uploaded bank statement? Matched records will be unmarked.')) return;
    try {
      const res = await fetch(`/api/bank-reconciliation/uploads/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Delete failed');
      toast.success('Statement deleted');
      setActiveId(null);
      setWorkspace(null);
      loadUploads();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete');
    }
  };

  const exportReconciliationCsv = () => {
    if (!workspace) return;
    const rows = [
      ['Date', 'Direction', 'Amount (NGN)', 'Description', 'Reference', 'Status', 'Matched Note'],
      ...workspace.upload.lines.map((l) => [
        fmtDate(l.transactionDate),
        l.direction.toUpperCase(),
        String(l.amount),
        l.description,
        l.reference || '',
        l.matchStatus,
        l.matchNote || '',
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reconciled-${workspace.upload.fileName.replace(/\.csv$/i, '')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredLines = useMemo(() => {
    if (!workspace) return [];
    const q = search.trim().toLowerCase();
    return workspace.upload.lines.filter((line) => {
      if (tab === 'unmatched' && line.matchStatus !== 'unmatched') return false;
      if (tab === 'matched' && line.matchStatus !== 'matched' && line.matchStatus !== 'expense_logged') return false;
      if (tab === 'flagged' && line.matchStatus !== 'flagged') return false;
      if (!q) return true;
      return (
        line.description.toLowerCase().includes(q) ||
        (line.reference && line.reference.toLowerCase().includes(q)) ||
        String(line.amount).includes(q)
      );
    });
  }, [workspace, tab, search]);

  const totalLines = workspace?.upload.lines.length || 0;
  const resolvedLines = workspace
    ? workspace.upload.lines.filter((l) => l.matchStatus === 'matched' || l.matchStatus === 'expense_logged' || l.matchStatus === 'ignored').length
    : 0;
  const progressPct = totalLines > 0 ? Math.round((resolvedLines / totalLines) * 100) : 0;

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <Landmark className="w-6 h-6 text-blue-600" />
            Bank Statement Reconciliation
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            Upload your bank CSV (GTBank, Access, Zenith, Moniepoint, OPay, Kuda, etc.) to auto-match transfers, log bank charges, and catch fake alerts.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={downloadSampleCsv} className="gap-1.5 self-start">
          <FileSpreadsheet className="w-4 h-4" />
          Download Sample CSV
        </Button>
      </div>

      {/* Upload Box */}
      <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 sm:p-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
              Bank / Fintech
            </label>
            <select
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              className="w-full h-10 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 px-3 text-sm"
            >
              {BANKS.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
              Account Number (optional)
            </label>
            <Input
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="e.g. 0123456789"
              className="h-10"
            />
          </div>
          <div className="md:col-span-6">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.txt"
              className="hidden"
              onChange={(e) => handleFileUpload(e.target.files?.[0])}
            />
            <Button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="w-full h-10 bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-2"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {uploading ? 'Parsing & Auto-Matching Statement...' : 'Upload Bank Statement CSV & Auto-Match'}
            </Button>
          </div>
        </div>
      </div>

      {/* Statement History Selector */}
      {!loadingList && uploads.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {uploads.map((u) => (
            <button
              key={u.id}
              type="button"
              onClick={() => setActiveId(u.id)}
              className={`shrink-0 rounded-xl border px-3.5 py-2 text-left transition-colors ${
                activeId === u.id
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40'
                  : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 hover:border-gray-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-gray-900 dark:text-white">
                  {u.bankName || 'Bank Statement'}
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    u.status === 'completed'
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                  }`}
                >
                  {u.matchedCount} matched · {u.unmatchedCount} left
                </span>
              </div>
              <p className="text-[11px] text-gray-500 mt-0.5 truncate max-w-[220px]">
                {u.fileName} ({fmtDate(u.periodStart)} – {fmtDate(u.periodEnd)})
              </p>
            </button>
          ))}
        </div>
      )}

      {/* Workspace Body */}
      {loadingWorkspace ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
        </div>
      ) : !workspace ? (
        <div className="rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 p-12 text-center space-y-2">
          <Landmark className="w-10 h-10 text-gray-400 mx-auto" />
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">
            No bank statement uploaded yet
          </h2>
          <p className="text-sm text-gray-500 max-w-md mx-auto">
            Export your monthly or weekly CSV statement from your bank app and upload it above. Supashop will automatically match credits to transfer sales and debits to recorded expenses.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Reconciliation KPI & Progress Card */}
          <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-gray-900 dark:text-white">
                  {workspace.upload.bankName || 'Statement'} · {workspace.upload.fileName}
                </h2>
                <p className="text-xs text-gray-500">
                  Period: {fmtDate(workspace.upload.periodStart)} to {fmtDate(workspace.upload.periodEnd)}
                  {workspace.upload.accountNumber ? ` · Acct: ${workspace.upload.accountNumber}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={exportReconciliationCsv} className="gap-1.5">
                  <Download className="w-3.5 h-3.5" />
                  Export Report
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDeleteUpload(workspace.upload.id)}
                  className="text-rose-600 hover:text-rose-700"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            {/* Progress Bar */}
            <div>
              <div className="flex justify-between text-xs font-medium mb-1">
                <span className="text-gray-600 dark:text-gray-400">
                  Reconciliation Progress ({resolvedLines} of {totalLines} bank lines resolved)
                </span>
                <span className="text-blue-600 dark:text-blue-400 font-bold">{progressPct}%</span>
              </div>
              <div className="h-2 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40 p-3">
                <p className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">Bank Credits (Money In)</p>
                <p className="text-lg font-bold text-gray-900 dark:text-white mt-0.5">
                  {fmt(Number(workspace.upload.totalCredits))}
                </p>
              </div>
              <div className="rounded-xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/40 p-3">
                <p className="text-xs text-rose-700 dark:text-rose-300 font-medium">Bank Debits (Money Out)</p>
                <p className="text-lg font-bold text-gray-900 dark:text-white mt-0.5">
                  {fmt(Number(workspace.upload.totalDebits))}
                </p>
              </div>
              <div className="rounded-xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/40 p-3">
                <p className="text-xs text-blue-700 dark:text-blue-300 font-medium">Unmatched Bank Lines</p>
                <p className="text-lg font-bold text-gray-900 dark:text-white mt-0.5">
                  {workspace.upload.unmatchedCount}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('missing')}
                className={`text-left rounded-xl border p-3 transition-colors ${
                  workspace.missingInBank.length > 0
                    ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                    : 'bg-gray-50 dark:bg-gray-800/40 border-gray-200 dark:border-gray-700'
                }`}
              >
                <p className="text-xs text-amber-800 dark:text-amber-300 font-semibold flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Recorded Sales Missing in Bank
                </p>
                <p className="text-lg font-bold text-gray-900 dark:text-white mt-0.5">
                  {workspace.missingInBank.length} ({fmt(workspace.missingInBank.reduce((s, m) => s + m.amount, 0))})
                </p>
              </button>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex flex-wrap gap-1 rounded-xl bg-gray-100 dark:bg-gray-900 p-1 border border-gray-200 dark:border-gray-800 text-xs font-medium">
              {(
                [
                  { id: 'all', label: `All (${totalLines})` },
                  { id: 'unmatched', label: `Unmatched (${workspace.upload.lines.filter((l) => l.matchStatus === 'unmatched').length})` },
                  { id: 'matched', label: `Matched (${workspace.upload.lines.filter((l) => l.matchStatus === 'matched' || l.matchStatus === 'expense_logged').length})` },
                  { id: 'flagged', label: `Flagged (${workspace.upload.lines.filter((l) => l.matchStatus === 'flagged').length})` },
                  { id: 'missing', label: `Missing in Bank (${workspace.missingInBank.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg transition-colors ${
                    tab === t.id
                      ? 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-xs'
                      : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab !== 'missing' && (
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search narration, ref, or amount..."
                className="sm:w-64 h-9 text-xs"
              />
            )}
          </div>

          {/* Table */}
          {tab === 'missing' ? (
            <div className="rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-white dark:bg-gray-900 overflow-hidden">
              <div className="px-4 py-3 bg-amber-50/70 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900/50">
                <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" />
                  SupaShop Transfers / POS Payments Not Found on This Bank Statement
                </h3>
                <p className="text-xs text-amber-800/80 dark:text-amber-300/80 mt-0.5">
                  Check these carefully: they could be unreceived / fake transfer alerts, reversed transfers, or payments sent to a different bank account.
                </p>
              </div>
              {workspace.missingInBank.length === 0 ? (
                <div className="py-12 text-center text-sm text-emerald-600 font-medium">
                  <CheckCircle2 className="w-8 h-8 mx-auto mb-2" />
                  Every recorded transfer and card sale in this period matched your bank statement!
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs uppercase text-gray-500">
                      <tr>
                        <th className="text-left p-3">Date</th>
                        <th className="text-left p-3">Order</th>
                        <th className="text-left p-3">Customer</th>
                        <th className="text-left p-3">Method</th>
                        <th className="text-left p-3">Reference</th>
                        <th className="text-right p-3">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {workspace.missingInBank.map((m) => (
                        <tr key={`${m.entityType}-${m.entityId}`} className="border-t border-gray-100 dark:border-gray-800">
                          <td className="p-3 text-xs text-gray-500 whitespace-nowrap">{fmtDate(m.date)}</td>
                          <td className="p-3 font-semibold">
                            <Link href={`/sales/${m.orderId}`} className="text-blue-600 hover:underline">
                              #{m.orderId}
                            </Link>
                          </td>
                          <td className="p-3 text-gray-700 dark:text-gray-300">{m.customerName}</td>
                          <td className="p-3 text-xs">{m.paymentMethod.replace('_', ' ')}</td>
                          <td className="p-3 text-xs text-gray-500">{m.reference || '—'}</td>
                          <td className="p-3 text-right font-bold text-amber-700 dark:text-amber-400">
                            {fmt(m.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="text-left p-3">Date</th>
                      <th className="text-left p-3">Narration / Reference</th>
                      <th className="text-right p-3">Amount</th>
                      <th className="text-left p-3">Status</th>
                      <th className="text-right p-3">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLines.map((line) => {
                      const amt = Number(line.amount);
                      const isCredit = line.direction === 'credit';
                      const isMatched = line.matchStatus === 'matched' || line.matchStatus === 'expense_logged';
                      const isBusy = busyLineId === line.id;

                      return (
                        <tr key={line.id} className="border-t border-gray-100 dark:border-gray-800 align-top hover:bg-gray-50/50 dark:hover:bg-gray-800/30">
                          <td className="p-3 text-xs text-gray-500 whitespace-nowrap">
                            {fmtDate(line.transactionDate)}
                          </td>
                          <td className="p-3 max-w-md">
                            <p className="font-medium text-gray-900 dark:text-white text-xs sm:text-sm break-words">
                              {line.description}
                            </p>
                            {line.reference && (
                              <p className="text-[11px] font-mono text-gray-400 mt-0.5">Ref: {line.reference}</p>
                            )}
                            {line.matchNote && (
                              <p className="text-[11px] text-blue-600 dark:text-blue-400 mt-0.5">
                                {line.matchNote}
                                {line.matchConfidence ? ` (${line.matchConfidence}% match)` : ''}
                              </p>
                            )}

                            {/* Inline manual matcher dropdown */}
                            {matchPickerLineId === line.id && (
                              <div className="mt-2 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/30 p-2.5 space-y-2">
                                <p className="text-[11px] font-semibold text-blue-800 dark:text-blue-300">
                                  Select a SupaShop record to link:
                                </p>
                                {isCredit ? (
                                  workspace.missingInBank.length === 0 ? (
                                    <p className="text-xs text-gray-500">No unreconciled transfer sales available in this period.</p>
                                  ) : (
                                    <div className="space-y-1 max-h-40 overflow-y-auto">
                                      {workspace.missingInBank.map((cand) => (
                                        <button
                                          key={`${cand.entityType}-${cand.entityId}`}
                                          type="button"
                                          onClick={() =>
                                            runLineAction(
                                              {
                                                lineId: line.id,
                                                action: 'match',
                                                entityType: cand.entityType,
                                                entityId: cand.entityId,
                                                note: `Matched to Order #${cand.orderId} (${cand.customerName})`,
                                              },
                                              `Matched to Order #${cand.orderId}`
                                            )
                                          }
                                          className="w-full text-left flex items-center justify-between rounded bg-white dark:bg-gray-900 px-2.5 py-1.5 text-xs hover:bg-blue-100/60 dark:hover:bg-blue-900/30 border border-gray-200 dark:border-gray-700"
                                        >
                                          <span>
                                            <strong>#{cand.orderId}</strong> · {cand.customerName} ({fmtDate(cand.date)})
                                          </span>
                                          <span className={Math.abs(cand.amount - amt) < 1 ? 'font-bold text-emerald-600' : 'font-semibold'}>
                                            {fmt(cand.amount)}
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  )
                                ) : workspace.unmatchedExpenses.length === 0 ? (
                                  <p className="text-xs text-gray-500">No unreconciled bank expenses found. Use &quot;Log Expense&quot; instead.</p>
                                ) : (
                                  <div className="space-y-1 max-h-40 overflow-y-auto">
                                    {workspace.unmatchedExpenses.map((exp) => (
                                      <button
                                        key={exp.entityId}
                                        type="button"
                                        onClick={() =>
                                          runLineAction(
                                            {
                                              lineId: line.id,
                                              action: 'match',
                                              entityType: 'expense',
                                              entityId: exp.entityId,
                                              note: `Matched to Expense: ${exp.category}`,
                                            },
                                            `Matched to ${exp.category} expense`
                                          )
                                        }
                                        className="w-full text-left flex items-center justify-between rounded bg-white dark:bg-gray-900 px-2.5 py-1.5 text-xs hover:bg-blue-100/60 border border-gray-200 dark:border-gray-700"
                                      >
                                        <span>
                                          <strong>{exp.category}</strong> ({fmtDate(exp.date)})
                                        </span>
                                        <span className={Math.abs(exp.amount - amt) < 1 ? 'font-bold text-emerald-600' : 'font-semibold'}>
                                          {fmt(exp.amount)}
                                        </span>
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                          <td
                            className={`p-3 text-right font-bold whitespace-nowrap ${
                              isCredit
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {isCredit ? '+' : '−'}
                            {fmt(amt)}
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            {isMatched ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 px-2 py-0.5 text-[11px] font-semibold">
                                <CheckCircle2 className="w-3 h-3" />
                                {line.matchStatus === 'expense_logged' ? 'Expense Logged' : 'Matched'}
                              </span>
                            ) : line.matchStatus === 'flagged' ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300 px-2 py-0.5 text-[11px] font-semibold">
                                <Flag className="w-3 h-3" />
                                Flagged
                              </span>
                            ) : line.matchStatus === 'ignored' ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400 px-2 py-0.5 text-[11px] font-medium">
                                Ignored
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 px-2 py-0.5 text-[11px] font-semibold">
                                Unmatched
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {isMatched || line.matchStatus === 'ignored' || line.matchStatus === 'flagged' ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => runLineAction({ lineId: line.id, action: 'unmatch' }, 'Line reset to unmatched')}
                                  className="h-7 text-xs gap-1"
                                >
                                  <Unlink className="w-3.5 h-3.5" />
                                  Unmatch
                                </Button>
                              ) : (
                                <>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={isBusy}
                                    onClick={() => setMatchPickerLineId(matchPickerLineId === line.id ? null : line.id)}
                                    className="h-7 text-xs gap-1"
                                  >
                                    <Link2 className="w-3.5 h-3.5" />
                                    Match
                                  </Button>
                                  {!isCredit && (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      disabled={isBusy}
                                      onClick={() => {
                                        setExpenseModalLine(line);
                                        setExpenseCategory(guessExpenseCategory(line.description));
                                        setExpenseNote(line.description);
                                      }}
                                      className="h-7 text-xs gap-1 text-blue-700 border-blue-200 hover:bg-blue-50"
                                    >
                                      <PlusCircle className="w-3.5 h-3.5" />
                                      Log Expense
                                    </Button>
                                  )}
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={isBusy}
                                    title="Flag discrepancy"
                                    onClick={() => runLineAction({ lineId: line.id, action: 'flag' }, 'Line flagged for review')}
                                    className="h-7 px-2 text-rose-600"
                                  >
                                    <Flag className="w-3.5 h-3.5" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={isBusy}
                                    title="Ignore non-operating entry"
                                    onClick={() => runLineAction({ lineId: line.id, action: 'ignore' }, 'Line marked ignored')}
                                    className="h-7 px-2 text-gray-500"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 1-Click Log Bank Debit as Expense Modal */}
      {expenseModalLine && (
        <div
          className="fixed inset-0 z-[100000] bg-black/60 flex items-center justify-center p-4"
          onClick={() => setExpenseModalLine(null)}
        >
          <div
            className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 max-w-md w-full p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white">
                Log Bank Debit as Shop Expense
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Creates a reconciled bank-transfer expense of{' '}
                <strong className="text-rose-600">{fmt(Number(expenseModalLine.amount))}</strong> on{' '}
                {fmtDate(expenseModalLine.transactionDate)}.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                Expense Category
              </label>
              <select
                value={expenseCategory}
                onChange={(e) => setExpenseCategory(e.target.value)}
                className="w-full h-10 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 px-3 text-sm"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                Note / Narration
              </label>
              <textarea
                rows={2}
                value={expenseNote}
                onChange={(e) => setExpenseNote(e.target.value)}
                className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setExpenseModalLine(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={busyLineId === expenseModalLine.id}
                onClick={() =>
                  runLineAction(
                    {
                      lineId: expenseModalLine.id,
                      action: 'log_expense',
                      category: expenseCategory,
                      note: expenseNote,
                    },
                    `Logged ${expenseCategory} expense & reconciled`
                  )
                }
                className="bg-blue-600 hover:bg-blue-700 text-white"
              >
                Save Expense &amp; Reconcile
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
