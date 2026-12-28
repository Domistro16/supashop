'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  Plus,
  Trash2,
  Truck,
  Wallet,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Search,
  Loader2,
  X,
  PackagePlus,
  Banknote,
  Calendar,
} from 'lucide-react';
import { useUser } from '@/context/UserContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface PurchaseItemRow {
  id: string;
  productId: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitCost: number;
  product?: {
    id: string;
    name: string;
    unitLabel?: string;
    price: number;
    stock: number;
  } | null;
}

interface PurchaseRecord {
  id: string;
  poNumber: string;
  status: string;
  totalAmount: number;
  transportCost: number;
  grandTotal: number;
  amountPaid: number;
  balanceOwed: number;
  paymentStatus: 'paid' | 'partial' | 'unpaid' | 'cancelled';
  dueStatus: 'overdue' | 'due_today' | 'due_soon' | 'upcoming' | 'no_date' | 'paid';
  daysDelta: number | null;
  dueDate: string | null;
  supplierInvoiceNumber: string | null;
  notes: string | null;
  createdAt: string;
  receivedAt: string | null;
  supplier?: { id: string; name: string; phone?: string | null; email?: string | null } | null;
  items: PurchaseItemRow[];
}

interface SupplierOption {
  id: string;
  name: string;
  phone?: string | null;
}

interface ProductOption {
  id: string;
  name: string;
  unitLabel?: string;
  price: number;
  costPrice?: number | null;
  stock: number;
}

interface DraftLine {
  mode: 'existing' | 'new';
  productId: string;
  newName: string;
  newCategory: string;
  newUnitLabel: string;
  quantity: string;
  unitCost: string;
  sellingPrice: string;
}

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

const fmtDate = (iso: string | null) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-NG', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

function addDaysISO(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const emptyLine = (): DraftLine => ({
  mode: 'existing',
  productId: '',
  newName: '',
  newCategory: 'Meat',
  newUnitLabel: 'kg',
  quantity: '',
  unitCost: '',
  sellingPrice: '',
});

export default function PurchasesHub() {
  const { currentShop } = useUser();

  const [orders, setOrders] = useState<PurchaseRecord[]>([]);
  const [summary, setSummary] = useState({
    totalPurchases: 0,
    totalPaid: 0,
    totalUnpaid: 0,
    unpaidCount: 0,
    overdueCount: 0,
  });
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<'all' | 'unpaid' | 'due' | 'paid'>('all');
  const [search, setSearch] = useState('');

  // New Purchase Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [supplierMode, setSupplierMode] = useState<'existing' | 'new'>('existing');
  const [supplierId, setSupplierId] = useState('');
  const [newSupplierName, setNewSupplierName] = useState('');
  const [newSupplierPhone, setNewSupplierPhone] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([emptyLine()]);
  const [transportCost, setTransportCost] = useState('');
  const [invoiceRef, setInvoiceRef] = useState('');
  const [payStatus, setPayStatus] = useState<'paid' | 'partial' | 'unpaid'>('unpaid');
  const [amountPaidNow, setAmountPaidNow] = useState('');
  const [dueDate, setDueDate] = useState(() => addDaysISO(7));
  const [receiveImmediately, setReceiveImmediately] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Pay Supplier Modal
  const [payModalPO, setPayModalPO] = useState<PurchaseRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'bank_transfer' | 'cash' | 'card'>('bank_transfer');
  const [payNote, setPayNote] = useState('');
  const [payNextDue, setPayNextDue] = useState('');
  const [paying, setPaying] = useState(false);

  const authHeaders = useCallback(() => {
    const token = localStorage.getItem('auth_token');
    const shopId = currentShop?.id || localStorage.getItem('current_shop_id') || '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(shopId ? { 'X-Shop-Id': shopId } : {}),
    };
  }, [currentShop?.id]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const headers = authHeaders();
      const [poRes, supRes, prodRes] = await Promise.all([
        fetch('/api/purchase-orders', { headers }),
        fetch('/api/suppliers', { headers }),
        fetch('/api/products', { headers }),
      ]);
      const [poData, supData, prodData] = await Promise.all([
        poRes.json(),
        supRes.json(),
        prodRes.json(),
      ]);

      if (poRes.ok) {
        setOrders(poData.purchaseOrders || []);
        if (poData.summary) setSummary(poData.summary);
      }
      if (supRes.ok) {
        setSuppliers(supData.suppliers || []);
        if ((supData.suppliers || []).length === 0) setSupplierMode('new');
      }
      if (prodRes.ok) {
        const list = Array.isArray(prodData) ? prodData : prodData.products || [];
        setProducts(
          list.map((p: any) => ({
            id: p.id,
            name: p.name,
            unitLabel: p.unitLabel || 'kg',
            price: Number(p.price || 0),
            costPrice: p.costPrice != null ? Number(p.costPrice) : null,
            stock: Number(p.stock || 0),
          }))
        );
      }
    } catch (err) {
      console.error('Failed to load purchases:', err);
      toast.error('Failed to load purchase records');
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    loadAll();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('new') === '1') setShowCreateModal(true);
      const initialTab = params.get('tab');
      if (initialTab === 'unpaid' || initialTab === 'due' || initialTab === 'paid') {
        setTab(initialTab);
      }
    }
  }, [loadAll]);

  const draftSubtotal = useMemo(() => {
    return lines.reduce((sum, line) => {
      const qty = Number(line.quantity) || 0;
      const cost = Number(line.unitCost) || 0;
      return sum + qty * cost;
    }, 0);
  }, [lines]);

  const draftGrandTotal = draftSubtotal + (Number(transportCost) || 0);

  const resetCreateForm = () => {
    setSupplierId('');
    setNewSupplierName('');
    setNewSupplierPhone('');
    setSupplierMode(suppliers.length > 0 ? 'existing' : 'new');
    setLines([emptyLine()]);
    setTransportCost('');
    setInvoiceRef('');
    setPayStatus('unpaid');
    setAmountPaidNow('');
    setDueDate(addDaysISO(7));
    setReceiveImmediately(true);
    setNotes('');
  };

  const updateLine = (idx: number, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const handleCreatePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (supplierMode === 'existing' && !supplierId) {
      toast.error('Select a supplier or switch to "+ New Supplier"');
      return;
    }
    if (supplierMode === 'new' && !newSupplierName.trim()) {
      toast.error('Enter the supplier / abattoir name');
      return;
    }

    const payloadItems = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const qty = Number(l.quantity);
      const cost = Number(l.unitCost);
      if (!Number.isFinite(qty) || qty <= 0) {
        toast.error(`Line #${i + 1}: enter a valid quantity (e.g. 50 or 12.5)`);
        return;
      }
      if (!Number.isFinite(cost) || cost <= 0) {
        toast.error(`Line #${i + 1}: enter the buying price per unit`);
        return;
      }
      if (l.mode === 'existing') {
        if (!l.productId) {
          toast.error(`Line #${i + 1}: select a product or switch to "+ New Part"`);
          return;
        }
        payloadItems.push({
          productId: l.productId,
          quantityOrdered: qty,
          unitCost: cost,
          ...(l.sellingPrice ? { sellingPrice: Number(l.sellingPrice) } : {}),
        });
      } else {
        if (!l.newName.trim()) {
          toast.error(`Line #${i + 1}: enter the meat part / product name`);
          return;
        }
        const sell = Number(l.sellingPrice);
        if (!Number.isFinite(sell) || sell <= 0) {
          toast.error(`Line #${i + 1}: enter a selling price for "${l.newName}"`);
          return;
        }
        payloadItems.push({
          quantityOrdered: qty,
          unitCost: cost,
          newProduct: {
            name: l.newName.trim(),
            categoryName: l.newCategory.trim() || 'Meat',
            unitLabel: l.newUnitLabel || 'kg',
            sellingPrice: sell,
          },
        });
      }
    }

    let paidNum = 0;
    if (payStatus === 'paid') {
      paidNum = draftGrandTotal;
    } else if (payStatus === 'partial') {
      paidNum = Number(amountPaidNow) || 0;
      if (paidNum <= 0 || paidNum >= draftGrandTotal) {
        toast.error('For part payment, enter an amount greater than 0 and less than the total');
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch('/api/purchase-orders', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          ...(supplierMode === 'existing'
            ? { supplierId }
            : { newSupplierName: newSupplierName.trim(), newSupplierPhone: newSupplierPhone.trim() || undefined }),
          items: payloadItems,
          transportCost: Number(transportCost) || 0,
          supplierInvoiceNumber: invoiceRef.trim() || undefined,
          paymentStatus: payStatus,
          amountPaid: paidNum,
          dueDate: payStatus === 'paid' ? null : dueDate || null,
          receiveImmediately,
          notes: notes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save purchase');

      toast.success(
        receiveImmediately
          ? 'Purchase recorded and added to stock immediately!'
          : 'Purchase order saved!'
      );
      setShowCreateModal(false);
      resetCreateForm();
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to record purchase');
    } finally {
      setSaving(false);
    }
  };

  const openPayModal = (po: PurchaseRecord) => {
    setPayModalPO(po);
    setPayAmount(String(po.balanceOwed));
    setPayMethod('bank_transfer');
    setPayNote('');
    setPayNextDue(po.dueDate ? po.dueDate.slice(0, 10) : addDaysISO(7));
  };

  const handleRecordSupplierPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalPO) return;
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error('Enter a valid amount paid');
      return;
    }

    setPaying(true);
    try {
      const res = await fetch(`/api/purchase-orders/${payModalPO.id}/payment`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          amount: amt,
          paymentMethod: payMethod,
          note: payNote.trim() || undefined,
          nextDueDate: payNextDue || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to record supplier payment');

      toast.success(
        data.balanceOwed <= 0.01
          ? `Purchase ${payModalPO.poNumber} marked PAID IN FULL!`
          : `Recorded ${fmt(amt)} payment. Remaining: ${fmt(data.balanceOwed)}`
      );
      setPayModalPO(null);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to record supplier payment');
    } finally {
      setPaying(false);
    }
  };

  const handleReceiveNow = async (poId: string) => {
    try {
      const res = await fetch(`/api/purchase-orders/${poId}/receive`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to receive stock');
      toast.success('Stock received into inventory!');
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to receive stock');
    }
  };

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((po) => {
      if (tab === 'unpaid' && po.balanceOwed <= 0.01) return false;
      if (tab === 'due' && !['overdue', 'due_today', 'due_soon'].includes(po.dueStatus)) return false;
      if (tab === 'paid' && po.paymentStatus !== 'paid') return false;
      if (q) {
        const hay = [
          po.poNumber,
          po.supplier?.name || '',
          po.supplierInvoiceNumber || '',
          ...po.items.map((i) => i.product?.name || ''),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, tab, search]);

  const dueBadge = (po: PurchaseRecord) => {
    if (po.paymentStatus === 'cancelled') {
      return <span className="rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-0.5 text-xs text-gray-500">Cancelled</span>;
    }
    if (po.balanceOwed <= 0.01) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-3 w-3" />
          Paid
        </span>
      );
    }
    if (po.dueStatus === 'overdue') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
          <AlertTriangle className="h-3 w-3" />
          Overdue {Math.abs(po.daysDelta || 0)}d
        </span>
      );
    }
    if (po.dueStatus === 'due_today') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
          <Clock className="h-3 w-3" />
          Due Today
        </span>
      );
    }
    if (po.dueStatus === 'due_soon') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50/70 dark:bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
          Due in {po.daysDelta}d
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-0.5 text-xs font-medium text-gray-600 dark:text-gray-300">
        {po.dueDate ? `Due ${fmtDate(po.dueDate)}` : 'Unpaid'}
      </span>
    );
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <Truck className="w-6 h-6 text-brand-600" />
            Stock Purchases &amp; Supplier Payables
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            Record meat parts bought for immediate sale, track whether you have paid the supplier, and get due-date alerts.
          </p>
        </div>
        <Button
          onClick={() => {
            resetCreateForm();
            setShowCreateModal(true);
          }}
          className="gap-1.5 bg-brand-600 hover:bg-brand-700 text-white"
        >
          <PackagePlus className="w-4 h-4" />
          Record Purchase (Buy Stock)
        </Button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4">
          <p className="text-xs font-medium text-gray-500">Total Stock Bought</p>
          <p className="text-xl font-bold text-gray-900 dark:text-white mt-1 tabular-nums">
            {fmt(summary.totalPurchases)}
          </p>
          <p className="text-xs text-gray-400 mt-0.5">{orders.length} purchase record(s)</p>
        </div>
        <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4">
          <p className="text-xs font-medium text-gray-500">Paid to Suppliers</p>
          <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {fmt(summary.totalPaid)}
          </p>
          <p className="text-xs text-gray-400 mt-0.5">Settled stock bills</p>
        </div>
        <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4">
          <p className="text-xs font-medium text-gray-500 flex items-center gap-1">
            <Wallet className="w-3.5 h-3.5 text-rose-500" />
            Unpaid Purchases (We Owe)
          </p>
          <p
            className={`text-xl font-bold mt-1 tabular-nums ${
              summary.totalUnpaid > 0.01 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {fmt(summary.totalUnpaid)}
          </p>
          <p className="text-xs text-gray-400 mt-0.5">
            {summary.unpaidCount} unpaid purchase{summary.unpaidCount === 1 ? '' : 's'}
          </p>
        </div>
        <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4">
          <p className="text-xs font-medium text-gray-500 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
            Overdue / Due Today
          </p>
          <p
            className={`text-xl font-bold mt-1 tabular-nums ${
              summary.overdueCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-gray-900 dark:text-white'
            }`}
          >
            {summary.overdueCount} bill{summary.overdueCount === 1 ? '' : 's'}
          </p>
          <p className="text-xs text-gray-400 mt-0.5">Requires supplier payment</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-gray-100 dark:bg-gray-900 p-1 border border-gray-200 dark:border-gray-800 text-xs font-medium">
          {(
            [
              { id: 'all', label: `All (${orders.length})` },
              { id: 'unpaid', label: `Unpaid (${summary.unpaidCount})` },
              { id: 'due', label: 'Due / Overdue' },
              { id: 'paid', label: 'Paid' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg transition ${
                tab === t.id
                  ? 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-xs'
                  : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search supplier, meat cut, ref..."
            className="pl-9 h-9 text-sm"
          />
        </div>
      </div>

      {/* Purchases Table */}
      <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden">
        {loading ? (
          <div className="py-16 flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-brand-600" />
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="py-16 text-center px-4">
            <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
              No stock purchase records found
            </p>
            <p className="text-xs text-gray-500 mt-1">
              Click <strong>Record Purchase (Buy Stock)</strong> when you buy meat parts so stock updates immediately and supplier payments stay tracked.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 dark:bg-gray-800/60 text-xs uppercase text-gray-500 dark:text-gray-400">
                <tr>
                  <th className="text-left px-4 py-3">Date &amp; Ref</th>
                  <th className="text-left px-4 py-3">Supplier</th>
                  <th className="text-left px-4 py-3">Meat Parts / Stock Bought</th>
                  <th className="text-right px-4 py-3">Total Cost</th>
                  <th className="text-right px-4 py-3">Paid</th>
                  <th className="text-right px-4 py-3">We Owe</th>
                  <th className="text-center px-4 py-3">Payment / Due</th>
                  <th className="text-right px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {filteredOrders.map((po) => (
                  <tr key={po.id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="font-semibold text-gray-900 dark:text-white">{po.poNumber}</div>
                      <div className="text-xs text-gray-500">{fmtDate(po.receivedAt || po.createdAt)}</div>
                      {po.supplierInvoiceNumber && (
                        <div className="text-[11px] text-gray-400">Inv: {po.supplierInvoiceNumber}</div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-gray-900 dark:text-white">
                        {po.supplier?.name || 'Supplier'}
                      </div>
                      {po.supplier?.phone && (
                        <div className="text-xs text-gray-500">{po.supplier.phone}</div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 max-w-xs">
                      <div className="space-y-0.5">
                        {po.items.map((item) => (
                          <div key={item.id} className="text-xs text-gray-700 dark:text-gray-300">
                            <span className="font-medium">{item.product?.name || 'Item'}</span>{' '}
                            <span className="text-gray-500">
                              · {fmtQty(item.quantityOrdered)} {item.product?.unitLabel || 'kg'} @ {fmt(item.unitCost)}
                            </span>
                          </div>
                        ))}
                        {po.transportCost > 0 && (
                          <div className="text-[11px] text-gray-400">
                            + Transport: {fmt(po.transportCost)}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-gray-900 dark:text-white tabular-nums whitespace-nowrap">
                      {fmt(po.grandTotal)}
                    </td>
                    <td className="px-4 py-3.5 text-right text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                      {fmt(po.amountPaid)}
                    </td>
                    <td
                      className={`px-4 py-3.5 text-right font-bold tabular-nums whitespace-nowrap ${
                        po.balanceOwed > 0.01 ? 'text-rose-600 dark:text-rose-400' : 'text-gray-400'
                      }`}
                    >
                      {po.balanceOwed > 0.01 ? fmt(po.balanceOwed) : '₦0'}
                    </td>
                    <td className="px-4 py-3.5 text-center whitespace-nowrap">
                      <div>{dueBadge(po)}</div>
                      {po.balanceOwed > 0.01 && po.dueDate && (
                        <div className="text-[11px] text-gray-400 mt-0.5">Due {fmtDate(po.dueDate)}</div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="flex justify-end gap-1.5">
                        {po.status !== 'received' && po.status !== 'cancelled' && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => handleReceiveNow(po.id)}
                          >
                            Receive Stock
                          </Button>
                        )}
                        {po.balanceOwed > 0.01 && (
                          <Button
                            size="sm"
                            className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                            onClick={() => openPayModal(po)}
                          >
                            <Banknote className="w-3.5 h-3.5" />
                            Pay
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* RECORD PURCHASE (BUY STOCK) MODAL */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-[100000] bg-black/60 flex items-center justify-center p-3 sm:p-4"
          onClick={() => !saving && setShowCreateModal(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-white dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800">
              <div>
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                  Record Stock Purchase (Buy Meat Parts)
                </h2>
                <p className="text-xs text-gray-500">
                  Log what you bought, update stock immediately for sale, and track supplier payment status.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !saving && setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreatePurchase} className="p-5 space-y-5">
              {/* Supplier */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
                    1. Supplier / Abattoir *
                  </label>
                  <button
                    type="button"
                    onClick={() => setSupplierMode((m) => (m === 'existing' ? 'new' : 'existing'))}
                    className="text-xs font-medium text-brand-600 hover:underline"
                  >
                    {supplierMode === 'existing' ? '+ Add New Supplier' : 'Choose Existing Supplier'}
                  </button>
                </div>

                {supplierMode === 'existing' ? (
                  <select
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="w-full h-10 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 px-3 text-sm"
                  >
                    <option value="">Select supplier...</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.phone ? `(${s.phone})` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      value={newSupplierName}
                      onChange={(e) => setNewSupplierName(e.target.value)}
                      placeholder="Supplier / Abattoir name *"
                      required
                    />
                    <Input
                      value={newSupplierPhone}
                      onChange={(e) => setNewSupplierPhone(e.target.value)}
                      placeholder="Phone number (optional)"
                    />
                  </div>
                )}
              </div>

              {/* Items Bought */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
                    2. Meat Parts / Stock Bought *
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs gap-1"
                    onClick={() => setLines((prev) => [...prev, emptyLine()])}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Another Part
                  </Button>
                </div>

                <div className="space-y-3">
                  {lines.map((line, idx) => {
                    const selectedProd = products.find((p) => p.id === line.productId);
                    const lineTotal = (Number(line.quantity) || 0) * (Number(line.unitCost) || 0);
                    return (
                      <div
                        key={idx}
                        className="rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/30 p-3.5 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-gray-700 dark:text-gray-200">
                              Item #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateLine(idx, {
                                  mode: line.mode === 'existing' ? 'new' : 'existing',
                                  productId: '',
                                })
                              }
                              className="text-brand-600 hover:underline font-medium"
                            >
                              {line.mode === 'existing' ? '+ Create new meat part' : 'Pick existing product'}
                            </button>
                          </div>
                          {lines.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-rose-500 hover:text-rose-700 p-1"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        {line.mode === 'existing' ? (
                          <select
                            value={line.productId}
                            onChange={(e) => {
                              const p = products.find((item) => item.id === e.target.value);
                              updateLine(idx, {
                                productId: e.target.value,
                                unitCost: p?.costPrice ? String(p.costPrice) : line.unitCost,
                                sellingPrice: p?.price ? String(p.price) : line.sellingPrice,
                              });
                            }}
                            className="w-full h-10 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 px-3 text-sm"
                          >
                            <option value="">Select meat part / product...</option>
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} (In stock: {fmtQty(p.stock)} {p.unitLabel || 'kg'} · Sell: {fmt(p.price)})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <Input
                              value={line.newName}
                              onChange={(e) => updateLine(idx, { newName: e.target.value })}
                              placeholder="Part name (e.g. Beef Boneless)"
                              className="sm:col-span-2"
                            />
                            <select
                              value={line.newUnitLabel}
                              onChange={(e) => updateLine(idx, { newUnitLabel: e.target.value })}
                              className="h-10 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 px-2.5 text-sm"
                            >
                              <option value="kg">Kilograms (kg)</option>
                              <option value="pcs">Pieces (pcs)</option>
                              <option value="carton">Cartons</option>
                              <option value="bag">Bags</option>
                            </select>
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="text-[11px] font-medium text-gray-500">
                              Qty Bought ({line.mode === 'existing' ? selectedProd?.unitLabel || 'kg' : line.newUnitLabel}) *
                            </label>
                            <Input
                              type="number"
                              step="any"
                              min="0.001"
                              value={line.quantity}
                              onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                              placeholder="e.g. 125.5"
                              className="mt-1"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-medium text-gray-500">
                              Buying Price / Unit (₦) *
                            </label>
                            <Input
                              type="number"
                              step="any"
                              min="1"
                              value={line.unitCost}
                              onChange={(e) => updateLine(idx, { unitCost: e.target.value })}
                              placeholder="e.g. 6200"
                              className="mt-1"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-medium text-gray-500">
                              Selling Price / Unit (₦){line.mode === 'new' ? ' *' : ' (optional update)'}
                            </label>
                            <Input
                              type="number"
                              step="any"
                              min="1"
                              value={line.sellingPrice}
                              onChange={(e) => updateLine(idx, { sellingPrice: e.target.value })}
                              placeholder="e.g. 7500"
                              className="mt-1"
                            />
                          </div>
                        </div>

                        {lineTotal > 0 && (
                          <div className="text-right text-xs text-gray-500">
                            Line cost: <strong className="text-gray-900 dark:text-white">{fmt(lineTotal)}</strong>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Extra Costs & Ref */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-gray-600 dark:text-gray-300">
                    Transport / Haulage Cost (₦, optional)
                  </label>
                  <Input
                    type="number"
                    min="0"
                    value={transportCost}
                    onChange={(e) => setTransportCost(e.target.value)}
                    placeholder="0"
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-600 dark:text-gray-300">
                    Supplier Receipt / Waybill # (optional)
                  </label>
                  <Input
                    value={invoiceRef}
                    onChange={(e) => setInvoiceRef(e.target.value)}
                    placeholder="e.g. WB-042"
                    className="mt-1"
                  />
                </div>
              </div>

              {/* Payment Status & Due Date */}
              <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
                    3. Have You Paid for This Purchase?
                  </label>
                  <span className="text-sm font-bold text-gray-900 dark:text-white tabular-nums">
                    Total: {fmt(draftGrandTotal)}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'unpaid', label: 'Not Paid Yet (Credit)' },
                      { id: 'partial', label: 'Part Payment' },
                      { id: 'paid', label: 'Paid in Full' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPayStatus(opt.id)}
                      className={`py-2 px-2.5 rounded-lg text-xs font-semibold border transition ${
                        payStatus === opt.id
                          ? 'bg-brand-600 text-white border-brand-600'
                          : 'bg-white dark:bg-gray-950 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {payStatus === 'partial' && (
                  <div>
                    <label className="text-xs font-medium text-gray-600 dark:text-gray-300">
                      Amount Paid Now (₦) *
                    </label>
                    <Input
                      type="number"
                      min="1"
                      max={Math.max(1, draftGrandTotal - 1)}
                      value={amountPaidNow}
                      onChange={(e) => setAmountPaidNow(e.target.value)}
                      placeholder="Enter amount paid upfront"
                      className="mt-1"
                    />
                  </div>
                )}

                {payStatus !== 'paid' && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-gray-600 dark:text-gray-300 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-amber-500" />
                      Agreed Payment Due Date (for Alerts)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className="w-44"
                      />
                      {[
                        { label: 'Tomorrow', days: 1 },
                        { label: '3 Days', days: 3 },
                        { label: '7 Days', days: 7 },
                        { label: '14 Days', days: 14 },
                        { label: '30 Days', days: 30 },
                      ].map((preset) => (
                        <button
                          key={preset.days}
                          type="button"
                          onClick={() => setDueDate(addDaysISO(preset.days))}
                          className="rounded-md border border-gray-200 dark:border-gray-700 px-2.5 py-1 text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Buy-to-sell immediately toggle */}
              <label className="flex items-start gap-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={receiveImmediately}
                  onChange={(e) => setReceiveImmediately(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-emerald-400 text-emerald-600"
                />
                <div className="text-xs">
                  <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                    Add straight to available stock (buy to sell immediately)
                  </p>
                  <p className="text-emerald-700 dark:text-emerald-400 mt-0.5">
                    Immediately increases product stock and updates average buying cost so you can sell it right away on POS.
                  </p>
                </div>
              </label>

              <div>
                <label className="text-xs font-medium text-gray-600 dark:text-gray-300">
                  Notes (optional)
                </label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Morning cow slaughter batch, agreed to pay Friday"
                  className="mt-1"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                <Button type="button" variant="outline" onClick={() => setShowCreateModal(false)} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving} className="bg-brand-600 hover:bg-brand-700 text-white gap-2">
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {receiveImmediately ? 'Save Purchase & Add Stock' : 'Save Purchase Draft'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECORD SUPPLIER PAYMENT MODAL */}
      {payModalPO && (
        <div
          className="fixed inset-0 z-[100000] bg-black/60 flex items-center justify-center p-4"
          onClick={() => !paying && setPayModalPO(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Pay Supplier · {payModalPO.poNumber}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  {payModalPO.supplier?.name} · Balance owed:{' '}
                  <strong className="text-rose-600">{fmt(payModalPO.balanceOwed)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => !paying && setPayModalPO(null)}
                className="p-1 rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRecordSupplierPayment} className="space-y-3.5">
              <div>
                <label className="text-xs font-medium text-gray-600 dark:text-gray-300">
                  Amount Paying Now (₦) *
                </label>
                <Input
                  type="number"
                  step="any"
                  min="1"
                  max={payModalPO.balanceOwed}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  required
                  className="mt-1"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-gray-600 dark:text-gray-300">
                  Payment Method
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as any)}
                  className="mt-1 w-full h-10 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 px-3 text-sm"
                >
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cash">Cash</option>
                  <option value="card">POS / Card</option>
                </select>
              </div>

              {Number(payAmount) < payModalPO.balanceOwed && (
                <div>
                  <label className="text-xs font-medium text-gray-600 dark:text-gray-300">
                    Next Due Date for Remaining Balance
                  </label>
                  <Input
                    type="date"
                    value={payNextDue}
                    onChange={(e) => setPayNextDue(e.target.value)}
                    className="mt-1"
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-medium text-gray-600 dark:text-gray-300">
                  Reference / Note (optional)
                </label>
                <Input
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="e.g. GTBank transfer ref"
                  className="mt-1"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setPayModalPO(null)} disabled={paying}>
                  Cancel
                </Button>
                <Button type="submit" disabled={paying} className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5">
                  {paying && <Loader2 className="w-4 h-4 animate-spin" />}
                  Confirm Payment
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
