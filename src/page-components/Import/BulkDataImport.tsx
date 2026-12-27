'use client';

import { useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  Upload,
  FileJson,
  CheckCircle2,
  AlertTriangle,
  Download,
  Loader2,
  Package,
  Building2,
  Receipt,
  Truck,
  TrendingDown,
  ShieldCheck,
  RotateCcw,
  ArrowRight,
} from 'lucide-react';
import Link from 'next/link';
import { useUser } from '@/context/UserContext';
import { Button } from '@/components/ui/button';

interface ImportSummary {
  dryRun: boolean;
  suppliers: { create: number; update: number };
  products: { create: number; update: number; totalStockQty: number; totalInventoryValue: number };
  companies: {
    create: number;
    update: number;
    openingBalancesCreated: number;
    openingBalancesSkipped: number;
  };
  orders: {
    create: number;
    skip: number;
    totalAmount: number;
    totalPaid: number;
    totalOutstanding: number;
  };
  expenses: { create: number; skip: number; totalAmount: number };
  errors: string[];
  warnings: string[];
}

interface ImportResponse {
  ok?: boolean;
  error?: string;
  summary?: ImportSummary;
  result?: {
    suppliersCreated: number;
    suppliersUpdated: number;
    productsCreated: number;
    productsUpdated: number;
    companiesCreated: number;
    companiesUpdated: number;
    openingBalancesCreated: number;
    ordersCreated: number;
    ordersSkipped: number;
    expensesCreated: number;
    expensesSkipped: number;
  };
}

const SAMPLE_TEMPLATE = {
  suppliers: [
    {
      name: 'Kano Abattoir Wholesale',
      contactPerson: 'Alhaji Musa',
      phone: '08030001111',
      address: 'Kano',
      notes: 'Primary beef & bone-in supplier',
    },
  ],
  products: [
    {
      name: 'Beef Boneless',
      categoryName: 'Beef',
      price: 7500,
      costPrice: 6200,
      stock: 145.5,
      unitLabel: 'kg',
      allowDecimalQty: true,
      supplierName: 'Kano Abattoir Wholesale',
    },
    {
      name: 'Cow Leg (Bokoto)',
      categoryName: 'Beef',
      price: 5800,
      costPrice: 4600,
      stock: 42.25,
      unitLabel: 'kg',
      allowDecimalQty: true,
    },
    {
      name: 'Goat Meat (Chevon)',
      categoryName: 'Goat',
      price: 8500,
      costPrice: 7100,
      stock: 68.0,
      unitLabel: 'kg',
      allowDecimalQty: true,
    },
  ],
  companies: [
    {
      name: 'Royal Palm Hotel Ltd',
      phone: '08091234567',
      email: 'procurement@royalpalm.ng',
      address: 'Victoria Island, Lagos',
      creditApproved: true,
      creditLimit: 2000000,
      creditDueDays: 14,
      openingBalance: 350000,
      openingBalanceDate: '2026-12-20',
      openingBalanceNote: 'Unpaid balance brought forward from physical ledger',
    },
    {
      name: 'Savannah Grill & Catering',
      phone: '08027654321',
      address: 'Ikeja, Lagos',
      creditApproved: true,
      creditLimit: 1000000,
      creditDueDays: 7,
    },
  ],
  orders: [
    {
      orderId: 'BOOK-2026-001',
      date: '2026-12-26',
      companyName: 'Savannah Grill & Catering',
      paymentStatus: 'partial',
      amountPaid: 100000,
      paymentMethod: 'bank_transfer',
      deductStock: false,
      notes: 'Morning kitchen delivery',
      items: [
        { productName: 'Beef Boneless', quantity: 22.5, unitPrice: 7500 },
        { productName: 'Goat Meat (Chevon)', quantity: 10, unitPrice: 8500 },
      ],
    },
  ],
  expenses: [
    {
      date: '2026-12-26',
      category: 'Cold Room Diesel',
      amount: 45000,
      paymentMethod: 'cash',
      note: 'Generator diesel for freezer room',
    },
  ],
};

const fmt = (n: number) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(n);

const fmtQty = (n: number) => {
  const rounded = Math.round(n * 1000) / 1000;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
};

export default function BulkDataImport() {
  const { currentShop } = useUser();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [rawJson, setRawJson] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportSummary | null>(null);
  const [importedResult, setImportedResult] = useState<ImportResponse['result'] | null>(null);
  const [busy, setBusy] = useState<'preview' | 'commit' | null>(null);
  const [showPasteBox, setShowPasteBox] = useState(false);

  const getHeaders = () => {
    const token = localStorage.getItem('auth_token');
    const shopId = currentShop?.id || localStorage.getItem('current_shop_id') || '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(shopId ? { 'X-Shop-Id': shopId } : {}),
    };
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([JSON.stringify(SAMPLE_TEMPLATE, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'supashop-opening-books-template.json';
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Sample template downloaded');
  };

  const runDryRun = async (jsonText: string) => {
    setParseError(null);
    setImportedResult(null);
    setPreview(null);

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(jsonText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('JSON file must be an object containing products, companies, orders, suppliers, or expenses.');
      }
    } catch (err: any) {
      setParseError(err?.message || 'Invalid JSON format');
      return;
    }

    setBusy('preview');
    try {
      const res = await fetch('/api/import/opening-data', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ ...parsed, dryRun: true }),
      });
      const data: ImportResponse = await res.json();
      if (data.summary) {
        setPreview(data.summary);
      }
      if (!res.ok) {
        setParseError(data.error || 'Validation failed — please review the errors below.');
        toast.error(data.error || 'Validation failed');
      } else {
        toast.success('Preview ready! Review the numbers below and click Confirm & Import.');
      }
    } catch (err: any) {
      setParseError(err?.message || 'Failed to validate import file');
      toast.error('Failed to validate import file');
    } finally {
      setBusy(null);
    }
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setFileName(file.name);
    try {
      const text = await file.text();
      setRawJson(text);
      await runDryRun(text);
    } catch {
      setParseError('Could not read the selected file.');
    }
  };

  const handleCommitImport = async () => {
    if (!rawJson.trim()) return;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      setParseError('Invalid JSON format');
      return;
    }

    setBusy('commit');
    setParseError(null);
    try {
      const res = await fetch('/api/import/opening-data', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ ...parsed, dryRun: false }),
      });
      const data: ImportResponse = await res.json();
      if (!res.ok) {
        if (data.summary) setPreview(data.summary);
        throw new Error(data.error || 'Import failed');
      }
      if (data.summary) setPreview(data.summary);
      if (data.result) setImportedResult(data.result);
      toast.success('Opening books imported successfully!');
    } catch (err: any) {
      setParseError(err?.message || 'Failed to import opening data');
      toast.error(err?.message || 'Failed to import opening data');
    } finally {
      setBusy(null);
    }
  };

  const handleReset = () => {
    setRawJson('');
    setFileName(null);
    setParseError(null);
    setPreview(null);
    setImportedResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const hasBlockingErrors = Boolean(preview?.errors?.length);

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Owner / Manager Tool • Safe Dry-Run Preview
          </div>
          <h1 className="mt-2 text-2xl font-bold text-gray-900 dark:text-white">
            Import Opening Books &amp; Data
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Populate{' '}
            <span className="font-semibold text-gray-800 dark:text-gray-200">
              {currentShop?.name || 'your shop'}
            </span>{' '}
            with opening cold-room stock (kg), corporate clients, who currently owes what, past deliveries, suppliers, and expenses in one upload.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handleDownloadTemplate} className="gap-2">
            <Download className="h-4 w-4" />
            Sample Template
          </Button>
          {(rawJson || preview || importedResult) && (
            <Button variant="ghost" onClick={handleReset} className="gap-1.5">
              <RotateCcw className="h-4 w-4" />
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* Upload Dropzone */}
      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0] || null;
            handleFileChange(file);
          }}
          onClick={() => fileInputRef.current?.click()}
          className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 bg-gray-50/70 px-6 py-10 text-center transition hover:border-brand-400 hover:bg-brand-50/30 dark:border-gray-700 dark:bg-gray-800/40 dark:hover:border-brand-500"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
          />
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-100 text-brand-600 dark:bg-brand-500/20 dark:text-brand-400">
            {busy === 'preview' ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : (
              <Upload className="h-6 w-6" />
            )}
          </div>
          <p className="mt-3 text-sm font-semibold text-gray-900 dark:text-white">
            {fileName ? `Loaded: ${fileName}` : 'Click to upload or drag & drop your opening data JSON file'}
          </p>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            We run a safe dry-run preview first — nothing is saved until you confirm. Re-uploading skips duplicate orders automatically.
          </p>
        </div>

        {/* Optional Paste JSON Toggle */}
        <div className="mt-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setShowPasteBox((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-600 hover:underline dark:text-brand-400"
          >
            <FileJson className="h-3.5 w-3.5" />
            {showPasteBox ? 'Hide JSON Editor' : 'Or paste JSON directly'}
          </button>
          <span className="text-xs text-gray-400">
            Supports: products (kg), companies + opening balances, historical orders, suppliers, expenses
          </span>
        </div>

        {showPasteBox && (
          <div className="mt-3 space-y-3">
            <textarea
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              rows={10}
              placeholder='Paste JSON here (e.g. { "products": [...], "companies": [...], "orders": [...] })'
              className="w-full rounded-xl border border-gray-200 bg-gray-50 p-3 font-mono text-xs text-gray-800 focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-950 dark:text-gray-200"
            />
            <div className="flex justify-end">
              <Button
                onClick={() => runDryRun(rawJson)}
                disabled={!rawJson.trim() || busy !== null}
                className="gap-2"
              >
                {busy === 'preview' && <Loader2 className="h-4 w-4 animate-spin" />}
                Validate &amp; Preview Import
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Parse / Validation Error Banner */}
      {parseError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">{parseError}</p>
              {preview?.errors && preview.errors.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
                  {preview.errors.map((err, idx) => (
                    <li key={idx}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Dry-Run Preview / Summary */}
      {preview && (
        <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                {importedResult ? 'Import Completed' : 'Dry-Run Preview (Nothing Saved Yet)'}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Verify the counts and financial totals against your physical books before confirming.
              </p>
            </div>
            {!importedResult && (
              <Button
                onClick={handleCommitImport}
                disabled={busy !== null || hasBlockingErrors}
                className="gap-2 bg-emerald-600 text-white hover:bg-emerald-700"
              >
                {busy === 'commit' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Confirm &amp; Import to {currentShop?.name || 'Shop'}
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-4 dark:border-gray-800 dark:bg-gray-800/50">
              <div className="flex items-center gap-2 text-xs font-medium text-gray-500 dark:text-gray-400">
                <Package className="h-4 w-4 text-brand-500" />
                Products / Stock
              </div>
              <p className="mt-2 text-lg font-bold text-gray-900 dark:text-white">
                +{preview.products.create} new / {preview.products.update} upd
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {fmtQty(preview.products.totalStockQty)} total qty • {fmt(preview.products.totalInventoryValue)}
              </p>
            </div>

            <div className="rounded-xl border border-gray-100 bg-gray-50 p-4 dark:border-gray-800 dark:bg-gray-800/50">
              <div className="flex items-center gap-2 text-xs font-medium text-gray-500 dark:text-gray-400">
                <Building2 className="h-4 w-4 text-indigo-500" />
                Companies
              </div>
              <p className="mt-2 text-lg font-bold text-gray-900 dark:text-white">
                +{preview.companies.create} new / {preview.companies.update} upd
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {preview.companies.openingBalancesCreated} opening debt balance(s)
              </p>
            </div>

            <div className="rounded-xl border border-gray-100 bg-gray-50 p-4 dark:border-gray-800 dark:bg-gray-800/50">
              <div className="flex items-center gap-2 text-xs font-medium text-gray-500 dark:text-gray-400">
                <Receipt className="h-4 w-4 text-emerald-500" />
                Orders / Invoices
              </div>
              <p className="mt-2 text-lg font-bold text-gray-900 dark:text-white">
                +{preview.orders.create} new ({preview.orders.skip} skip)
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Billed {fmt(preview.orders.totalAmount)} • Owing {fmt(preview.orders.totalOutstanding)}
              </p>
            </div>

            <div className="rounded-xl border border-gray-100 bg-gray-50 p-4 dark:border-gray-800 dark:bg-gray-800/50">
              <div className="flex items-center gap-2 text-xs font-medium text-gray-500 dark:text-gray-400">
                <Truck className="h-4 w-4 text-amber-500" />
                Suppliers
              </div>
              <p className="mt-2 text-lg font-bold text-gray-900 dark:text-white">
                +{preview.suppliers.create} new / {preview.suppliers.update} upd
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Matched automatically by name
              </p>
            </div>

            <div className="rounded-xl border border-gray-100 bg-gray-50 p-4 dark:border-gray-800 dark:bg-gray-800/50">
              <div className="flex items-center gap-2 text-xs font-medium text-gray-500 dark:text-gray-400">
                <TrendingDown className="h-4 w-4 text-rose-500" />
                Expenses
              </div>
              <p className="mt-2 text-lg font-bold text-gray-900 dark:text-white">
                +{preview.expenses.create} new ({preview.expenses.skip} skip)
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Total {fmt(preview.expenses.totalAmount)}
              </p>
            </div>
          </div>

          {preview.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
              <p className="font-semibold">Notes &amp; Skipped Duplicates ({preview.warnings.length})</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                {preview.warnings.slice(0, 12).map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
                {preview.warnings.length > 12 && (
                  <li>...and {preview.warnings.length - 12} more</li>
                )}
              </ul>
            </div>
          )}

          {importedResult && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="h-5 w-5" />
                All opening data has been saved to {currentShop?.name || 'your shop'}!
              </div>
              <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
                Created {importedResult.productsCreated} product(s), updated {importedResult.productsUpdated}, created {importedResult.companiesCreated} company account(s), recorded {importedResult.openingBalancesCreated} opening balance(s), imported {importedResult.ordersCreated} order(s), and saved {importedResult.expensesCreated} expense(s).
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  href="/products"
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-gray-800 shadow-sm hover:bg-gray-50 dark:bg-gray-900 dark:text-gray-200"
                >
                  View Stock <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/dashboard/debtors"
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-gray-800 shadow-sm hover:bg-gray-50 dark:bg-gray-900 dark:text-gray-200"
                >
                  Check Companies Owing <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/reports/daily"
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-gray-800 shadow-sm hover:bg-gray-50 dark:bg-gray-900 dark:text-gray-200"
                >
                  Open BOD / EOD Report <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
