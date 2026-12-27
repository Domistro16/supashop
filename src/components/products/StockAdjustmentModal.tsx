'use client';

import { useEffect, useState } from 'react';
import { X, Loader2, Scale, ArrowDownCircle, ArrowUpCircle } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useUser } from '@/context/UserContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getProducts } from '@/lib/shopClient';

const ADJUSTMENT_REASONS = [
  'Spoilage / Expired Meat',
  'Trimming / Bone & Fat Loss',
  'Thaw / Drip Weight Loss',
  'Cold-Room Shrinkage',
  'Physical Scale Count Correction',
  'Damaged / Unsellable',
  'Found / Unrecorded Stock',
  'Other',
];

interface ProductOption {
  id: string;
  name: string;
  stock: number;
  unitLabel: string;
}

interface RecentAdjustment {
  id: string;
  quantityDelta: string | number;
  reason: string;
  status: string;
  createdAt: string;
  product: { name: string; unitLabel?: string };
}

export default function StockAdjustmentModal({
  onClose,
  onSuccess,
}: {
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const { currentShop } = useUser();
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [recent, setRecent] = useState<RecentAdjustment[]>([]);
  const [loading, setLoading] = useState(true);

  const [productId, setProductId] = useState('');
  const [direction, setDirection] = useState<'decrease' | 'increase'>('decrease');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState(ADJUSTMENT_REASONS[0]);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const authHeaders = () => {
    const token = localStorage.getItem('auth_token');
    const shopId = currentShop?.id || localStorage.getItem('current_shop_id') || '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(shopId ? { 'X-Shop-Id': shopId } : {}),
    };
  };

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [prods, adjRes] = await Promise.all([
          getProducts(),
          fetch('/api/stock-adjustments', { headers: authHeaders() }).then((r) => (r.ok ? r.json() : { adjustments: [] })),
        ]);
        const mapped = (prods || []).map((p: any) => ({
          id: p.id,
          name: p.name,
          stock: Number(p.stock) || 0,
          unitLabel: p.unitLabel || 'pcs',
        }));
        setProducts(mapped);
        if (mapped.length > 0) setProductId(mapped[0].id);
        setRecent((adjRes.adjustments || []).slice(0, 6));
      } catch {
        toast.error('Failed to load products');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [currentShop?.id]);

  const selectedProduct = products.find((p) => p.id === productId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(quantity);
    if (!productId || !Number.isFinite(qty) || qty <= 0) {
      toast.error('Enter a valid quantity greater than 0');
      return;
    }
    const delta = direction === 'decrease' ? -qty : qty;

    setSubmitting(true);
    try {
      const res = await fetch('/api/stock-adjustments', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          productId,
          quantityDelta: delta,
          reason,
          notes: notes.trim() || undefined,
          autoApprove: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to log stock adjustment');

      const status = json.adjustment?.status;
      toast.success(
        status === 'approved'
          ? `Stock adjusted (${delta > 0 ? '+' : ''}${delta} ${selectedProduct?.unitLabel || ''})`
          : 'Stock adjustment requested for manager approval'
      );
      if (onSuccess) onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Adjustment failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100000] bg-black/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-amber-600" />
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">
                Log Spoilage / Stock Adjustment
              </h2>
              <p className="text-xs text-gray-500">
                Record trimming loss, cold-room shrinkage, spoilage, or scale corrections (supports decimal kg).
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading ? (
          <div className="py-10 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                Product / Meat Cut
              </label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full h-10 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 px-3 text-sm"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — Current: {p.stock} {p.unitLabel}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDirection('decrease')}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold ${
                  direction === 'decrease'
                    ? 'border-rose-600 bg-rose-50 text-rose-700 dark:bg-rose-950/30 dark:text-rose-300'
                    : 'border-gray-200 dark:border-gray-700 text-gray-600'
                }`}
              >
                <ArrowDownCircle className="w-4 h-4" />
                Deduct Loss / Spoilage
              </button>
              <button
                type="button"
                onClick={() => setDirection('increase')}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold ${
                  direction === 'increase'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300'
                    : 'border-gray-200 dark:border-gray-700 text-gray-600'
                }`}
              >
                <ArrowUpCircle className="w-4 h-4" />
                Add Found Stock
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Quantity ({selectedProduct?.unitLabel || 'kg'})
                </label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder="e.g. 2.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Reason
                </label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full h-10 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 px-2.5 text-xs sm:text-sm"
                >
                  {ADJUSTMENT_REASONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                Notes (optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Morning trimming waste from 80kg beef batch"
                className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={submitting} className="bg-blue-600 hover:bg-blue-700 text-white">
                {submitting ? 'Saving...' : 'Save Adjustment'}
              </Button>
            </div>
          </form>
        )}

        {recent.length > 0 && (
          <div className="border-t border-gray-100 dark:border-gray-800 pt-3 space-y-1.5">
            <p className="text-xs font-semibold text-gray-500 uppercase">Recent Adjustments</p>
            {recent.map((a) => (
              <div key={a.id} className="flex items-center justify-between text-xs text-gray-600 dark:text-gray-300">
                <span className="truncate pr-2">
                  <strong>{a.product.name}</strong> · {a.reason}
                </span>
                <span className={`font-bold shrink-0 ${Number(a.quantityDelta) < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {Number(a.quantityDelta) > 0 ? '+' : ''}
                  {Number(a.quantityDelta)} {a.product.unitLabel || ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
