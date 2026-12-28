'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  Search,
  ScanLine,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  Sparkles,
  Banknote,
  Landmark,
  CreditCard,
  CheckCircle2,
  Printer,
  MessageCircle,
  ArrowRight,
  Package,
  Upload,
  X,
  Loader2,
} from 'lucide-react';
import { Link } from '@/lib/react-router-compat';
import { getProducts, record_sale, getShop } from '@/lib/shopClient';
import api, { Customer, InstallmentInput, LoyaltySettings } from '@/lib/api';
import { useAuth } from '@/auth';
import CustomerSearchSelect from '@/components/customers/CustomerSearchSelect';
import BarcodeScanner from '@/components/common/BarcodeScanner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { waLink, receiptMessage } from '@/lib/utils/whatsapp';

type POSProduct = {
  id: string;
  name: string;
  stock: number;
  unitLabel: string;
  allowDecimalQty: boolean;
  price: number;
  category: string;
  barcode?: string | null;
  packSize: number;
  packName?: string | null;
  packPrice?: number | null;
};

type CartItem = {
  product: POSProduct;
  unitMode: 'piece' | 'pack';
  quantity: number; // base unit quantity (e.g. kg or pieces) if piece mode, number of packs if pack mode
  discountPercent: number;
};

type PaymentMethod = 'cash' | 'bank_transfer' | 'card';

const formatNGN = (n: number) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(n);

const formatQty = (n: number) => {
  const rounded = Math.round(n * 1000) / 1000;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
};

export default function PointOfSale() {
  const { currentShop } = useAuth();
  const [products, setProducts] = useState<POSProduct[]>([]);
  const [shopInfo, setShopInfo] = useState<{ name: string; address?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [scannerOpen, setScannerOpen] = useState(false);

  // Cart state
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [loyaltySettings, setLoyaltySettings] = useState<LoyaltySettings | null>(null);
  const [pointsToRedeem, setPointsToRedeem] = useState(0);

  // Payment state
  const [paymentType, setPaymentType] = useState<'full' | 'installment' | 'credit'>('full');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [transferNotes, setTransferNotes] = useState('');
  const [transferProof, setTransferProof] = useState<File | null>(null);
  const [creditDueDate, setCreditDueDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });

  // Split / Credit state
  const [installments, setInstallments] = useState<InstallmentInput[]>([]);
  const [installmentProofs, setInstallmentProofs] = useState<(File | null)[]>([]);
  const [instAmount, setInstAmount] = useState<string>('');
  const [instMethod, setInstMethod] = useState<PaymentMethod>('cash');
  const [instNotes, setInstNotes] = useState('');
  const [instProof, setInstProof] = useState<File | null>(null);

  // AI Cashier state
  const [aiInput, setAiInput] = useState('');
  const [aiDrafting, setAiDrafting] = useState(false);
  const [aiNotes, setAiNotes] = useState<string[]>([]);

  // Submit & completed sale state
  const [submitting, setSubmitting] = useState(false);
  const [completedSale, setCompletedSale] = useState<{
    id: string;
    orderId: string;
    total: number;
    amountPaid: number;
    outstanding: number;
    customerName?: string;
    customerPhone?: string;
    items: Array<{ name: string; quantity: number; lineTotal: number }>;
    queued?: boolean;
  } | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);

  const canGiveDiscount = useMemo(() => {
    if (!currentShop) return false;
    return currentShop.role === 'owner' || currentShop.permissions?.includes('sales:discount');
  }, [currentShop]);

  const loadProducts = async () => {
    setLoading(true);
    try {
      const [prods, shop] = await Promise.all([getProducts(), getShop()]);
      const mapped: POSProduct[] = (prods || []).map((p: any) => ({
        id: p.id,
        name: p.name,
        stock: Number(p.stock) || 0,
        unitLabel: p.unitLabel || 'pcs',
        allowDecimalQty: Boolean(p.allowDecimalQty) || ['kg', 'g', 'l', 'litre', 'litres', 'lb', 'ton'].includes(String(p.unitLabel || '').toLowerCase()),
        price: Number(p.price) || 0,
        category: p.category || 'Uncategorised',
        barcode: p.barcode || null,
        packSize: Math.max(1, Number(p.packSize) || 1),
        packName: p.packName || null,
        packPrice: p.packPrice != null ? Number(p.packPrice) : null,
      }));
      setProducts(mapped);
      if (shop) setShopInfo({ name: shop.name, address: shop.address || undefined });
    } catch (err) {
      console.error('POS load error:', err);
      toast.error('Failed to load products');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, [currentShop?.id]);

  useEffect(() => {
    if (!selectedCustomer) {
      setPointsToRedeem(0);
      return;
    }
    if (loyaltySettings) return;
    api.loyalty
      .getOverview()
      .then((o) => setLoyaltySettings(o.settings))
      .catch(() => {});
  }, [selectedCustomer, loyaltySettings]);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCat = categoryFilter === 'All' || p.category === categoryFilter;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q))
      );
    });
  }, [products, search, categoryFilter]);

  const addToCart = (product: POSProduct, mode: 'piece' | 'pack' = 'piece', qty = 1, discountPercent = 0) => {
    if (product.stock <= 0) {
      toast.error(`${product.name} is out of stock`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        const nextQty = Math.round((existing.quantity + qty) * 1000) / 1000;
        const needed = existing.unitMode === 'pack' ? nextQty * product.packSize : nextQty;
        if (needed > product.stock + 0.0005) {
          toast.error(`Only ${formatQty(product.stock)} ${product.unitLabel} available in stock`);
          return prev;
        }
        return prev.map((c) =>
          c.product.id === product.id ? { ...c, quantity: nextQty } : c
        );
      }
      const effectiveMode = mode === 'pack' && product.packSize > 1 && product.stock >= product.packSize ? 'pack' : 'piece';
      const maxUnits = effectiveMode === 'pack' ? Math.floor(product.stock / product.packSize) : product.stock;
      const defaultQty = Math.min(qty, maxUnits);
      return [...prev, { product, unitMode: effectiveMode, quantity: Math.max(0.01, defaultQty), discountPercent }];
    });
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const nextQty = Math.round((item.quantity + delta) * 1000) / 1000;
          if (nextQty <= 0) return null;
          const needed = item.unitMode === 'pack' ? nextQty * item.product.packSize : nextQty;
          if (needed > item.product.stock + 0.0005) {
            toast.error(`Only ${formatQty(item.product.stock)} ${item.product.unitLabel} in stock`);
            return item;
          }
          return { ...item, quantity: nextQty };
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const setCartQtyExact = (productId: string, rawVal: string) => {
    const parsed = Number(rawVal);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    setCart((prev) =>
      prev.map((item) => {
        if (item.product.id !== productId) return item;
        const nextQty = item.unitMode === 'pack' ? Math.floor(parsed) : Math.round(parsed * 1000) / 1000;
        const needed = item.unitMode === 'pack' ? nextQty * item.product.packSize : nextQty;
        if (needed > item.product.stock + 0.0005) {
          toast.error(`Max available is ${formatQty(item.product.stock)} ${item.product.unitLabel}`);
          return item;
        }
        return { ...item, quantity: nextQty };
      })
    );
  };

  const setCartUnitMode = (productId: string, unitMode: 'piece' | 'pack') => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.product.id !== productId) return item;
        if (unitMode === 'pack' && item.product.stock < item.product.packSize) {
          toast.error(`Need at least ${item.product.packSize} pieces to sell a ${item.product.packName || 'pack'}`);
          return item;
        }
        const maxQty = unitMode === 'pack' ? Math.floor(item.product.stock / item.product.packSize) : item.product.stock;
        return {
          ...item,
          unitMode,
          quantity: Math.min(Math.max(1, item.quantity), Math.max(1, maxQty)),
        };
      })
    );
  };

  const setCartDiscount = (productId: string, discountPercent: number) => {
    const safe = Math.min(100, Math.max(0, Number.isFinite(discountPercent) ? discountPercent : 0));
    setCart((prev) =>
      prev.map((item) => (item.product.id === productId ? { ...item, discountPercent: safe } : item))
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const getLineTotal = (item: CartItem) => {
    const raw =
      item.unitMode === 'pack'
        ? item.quantity * (item.product.packPrice ?? item.product.price * item.product.packSize)
        : item.quantity * item.product.price;
    return raw * (1 - item.discountPercent / 100);
  };

  const subtotal = useMemo(() => cart.reduce((sum, item) => sum + getLineTotal(item), 0), [cart]);

  const customerPoints = selectedCustomer?.loyaltyPoint?.points ?? 0;
  const nairaPerPoint = loyaltySettings?.nairaPerPoint ?? 0;
  const redemptionEnabled = Boolean(loyaltySettings?.enabled && selectedCustomer && customerPoints > 0 && nairaPerPoint > 0);
  const maxRedeemablePoints = redemptionEnabled
    ? Math.min(customerPoints, Math.floor(subtotal / Math.max(nairaPerPoint, 0.0001)))
    : 0;
  const redemptionDiscount = Math.min(subtotal, Math.max(0, pointsToRedeem) * nairaPerPoint);
  const grandTotal = Math.max(0, subtotal - redemptionDiscount);

  const paidInInstallments = useMemo(
    () => installments.reduce((sum, inst) => sum + Number(inst.amount || 0), 0),
    [installments]
  );
  const outstandingBalance = paymentType === 'full' ? 0 : Math.max(0, grandTotal - paidInInstallments);

  const handleBarcodeScan = (code: string) => {
    const found = products.find((p) => p.barcode === code);
    if (!found) {
      toast.error(`No product matches barcode ${code}`);
      return;
    }
    addToCart(found);
    setScannerOpen(false);
    toast.success(`Added ${found.name}`);
  };

  const handleAddInstallment = () => {
    const amt = Number(instAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error('Enter a valid payment amount');
      return;
    }
    if (amt > outstandingBalance + 0.01) {
      toast.error(`Amount exceeds remaining balance (${formatNGN(outstandingBalance)})`);
      return;
    }
    setInstallments((prev) => [
      ...prev,
      {
        amount: amt,
        paymentMethod: instMethod,
        notes: instNotes.trim() ? instNotes.trim().slice(0, 500) : undefined,
      },
    ]);
    setInstallmentProofs((prev) => [...prev, instMethod === 'bank_transfer' ? instProof : null]);
    setInstAmount('');
    setInstNotes('');
    setInstProof(null);
  };

  const handleAiCashier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (aiInput.trim().length < 3) {
      toast.error('Describe the sale first (e.g., "2 Milo and 1 Peak milk, paid transfer")');
      return;
    }
    setAiDrafting(true);
    setAiNotes([]);
    try {
      const token = localStorage.getItem('auth_token');
      const shopId = currentShop?.id || localStorage.getItem('current_shop_id') || '';
      const res = await fetch('/api/ai/cashier', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(shopId ? { 'X-Shop-Id': shopId } : {}),
        },
        body: JSON.stringify({ instruction: aiInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI Cashier could not draft this sale');

      const draft = data.draft;
      const productMap = new Map(products.map((p) => [p.id, p]));
      const nextCart: CartItem[] = [];

      for (const line of draft.lines || []) {
        const prod = productMap.get(line.productId);
        if (!prod || prod.stock <= 0) continue;
        const safeQty = Math.min(Math.max(1, Math.floor(line.quantity || 1)), prod.stock);
        nextCart.push({
          product: prod,
          unitMode: 'piece',
          quantity: safeQty,
          discountPercent: canGiveDiscount ? Number(line.discountPercent || 0) : 0,
        });
      }

      if (nextCart.length > 0) {
        setCart(nextCart);
      }

      if (draft.customerId) {
        try {
          const resCustomers = await api.customers.getAll();
          const list = Array.isArray(resCustomers) ? resCustomers : resCustomers.customers || [];
          const matched = list.find((c: Customer) => c.id === draft.customerId);
          if (matched) setSelectedCustomer(matched);
        } catch {
          // Non-fatal
        }
      }

      if (draft.paymentType === 'installment') {
        setPaymentType('installment');
        setInstallments(draft.installments || []);
        setInstallmentProofs((draft.installments || []).map(() => null));
      } else {
        setPaymentType('full');
        setPaymentMethod(draft.paymentMethod || 'cash');
        if (draft.transferNotes) setTransferNotes(draft.transferNotes);
      }

      setAiNotes(Array.isArray(draft.clarifications) ? draft.clarifications : []);
      toast.success('Sale draft loaded — review and click Complete Sale');
    } catch (err: any) {
      toast.error(err?.message || 'AI Cashier failed');
    } finally {
      setAiDrafting(false);
    }
  };

  const resetRegister = () => {
    setCart([]);
    setSelectedCustomer(null);
    setPointsToRedeem(0);
    setPaymentType('full');
    setPaymentMethod('cash');
    setTransferNotes('');
    setTransferProof(null);
    setInstallments([]);
    setInstallmentProofs([]);
    setInstAmount('');
    setInstNotes('');
    setInstProof(null);
    setAiInput('');
    setAiNotes([]);
    setCompletedSale(null);
    searchRef.current?.focus();
  };

  const handleCheckout = async () => {
    if (cart.length === 0) {
      toast.error('Add at least one product to the cart');
      return;
    }

    if (paymentType === 'credit' && !selectedCustomer) {
      toast.error('Select a company / customer for a Pay Later (Credit) sale');
      return;
    }

    if (paymentType === 'installment' && installments.length === 0 && !selectedCustomer) {
      toast.error('Select a customer when recording a credit sale with ₦0 initial payment');
      return;
    }

    setSubmitting(true);
    try {
      const saleItemsPayload = cart.map((item) => {
        const pieces = item.unitMode === 'pack' ? item.quantity * item.product.packSize : item.quantity;
        return {
          product: item.product.id,
          quantity: pieces,
          unitCost: item.product.price,
          discountPercent: item.discountPercent,
          unitMode: item.unitMode,
          ...(item.unitMode === 'pack'
            ? {
                packQuantity: item.quantity,
                packSize: item.product.packSize,
                packName: item.product.packName,
                packPrice: item.product.packPrice,
              }
            : {}),
        };
      });

      const redemption =
        redemptionEnabled && pointsToRedeem > 0
          ? { pointsRedeemed: pointsToRedeem, redemptionDiscount }
          : {};

      const sale = await record_sale(
        saleItemsPayload,
        selectedCustomer?.id,
        paymentType === 'full'
          ? {
              paymentType: 'full',
              paymentMethod,
              amountPaid: grandTotal,
              notes: paymentMethod === 'bank_transfer' && transferNotes.trim() ? transferNotes.trim() : undefined,
              ...redemption,
            }
          : paymentType === 'credit'
            ? {
                paymentType: 'credit',
                amountPaid: 0,
                creditDueDate: creditDueDate || undefined,
                ...redemption,
              }
            : {
                paymentType: 'installment',
                installments,
                creditDueDate: creditDueDate || undefined,
                ...redemption,
              }
      );

      if (!sale) throw new Error('Failed to record sale');

      const isQueued = Boolean((sale as any)?.queued);

      // Upload proofs if online
      if (!isQueued) {
        const createdInstallments: Array<{ id: string }> = Array.isArray(sale?.installments)
          ? sale.installments
          : [];
        const uploads: Promise<any>[] = [];

        if (paymentType === 'full' && paymentMethod === 'bank_transfer' && transferProof && createdInstallments[0]?.id) {
          const fd = new FormData();
          fd.append('file', transferProof);
          fd.append('orderId', sale.id);
          fd.append('installmentId', createdInstallments[0].id);
          uploads.push(fetch('/api/upload', { method: 'POST', body: fd }));
        }

        if (paymentType === 'installment') {
          installmentProofs.forEach((file, idx) => {
            const target = createdInstallments[idx];
            if (file && target?.id) {
              const fd = new FormData();
              fd.append('file', file);
              fd.append('orderId', sale.id);
              fd.append('installmentId', target.id);
              uploads.push(fetch('/api/upload', { method: 'POST', body: fd }));
            }
          });
        }

        if (uploads.length > 0) {
          await Promise.allSettled(uploads);
        }
      }

      const paidNow = paymentType === 'full' ? grandTotal : paymentType === 'credit' ? 0 : paidInInstallments;
      setCompletedSale({
        id: sale.id,
        orderId: sale.orderId || sale.id,
        total: grandTotal,
        amountPaid: paidNow,
        outstanding: Math.max(0, grandTotal - paidNow),
        customerName: selectedCustomer?.name,
        customerPhone: selectedCustomer?.phone || undefined,
        items: cart.map((item) => ({
          name:
            item.unitMode === 'pack'
              ? `${item.product.name} (${item.quantity} ${item.product.packName || 'pack'})`
              : item.product.name,
          quantity: item.quantity,
          lineTotal: getLineTotal(item),
        })),
        queued: isQueued,
      });

      toast.success(isQueued ? 'Sale saved offline — will sync automatically' : 'Sale completed!');
      loadProducts();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to complete sale');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <ShoppingCart className="w-6 h-6 text-blue-600" />
            Point of Sale
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
            Fast multi-item checkout with Cash, Transfer, POS/Card, Split Payments &amp; AI entry.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setScannerOpen(true)} className="gap-1.5">
            <ScanLine className="w-4 h-4" />
            Scan Barcode
          </Button>
          <Link
            href="/sales"
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-xs sm:text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            View History
          </Link>
        </div>
      </div>

      {/* AI Natural Language Cashier Bar */}
      <form
        onSubmit={handleAiCashier}
        className="mb-4 rounded-xl border border-blue-200/80 dark:border-blue-900/50 bg-blue-50/50 dark:bg-blue-950/20 p-3 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center"
      >
        <div className="flex items-center gap-2 text-blue-700 dark:text-blue-300 text-xs font-semibold shrink-0">
          <Sparkles className="w-4 h-4" />
          AI Quick Entry
        </div>
        <input
          type="text"
          value={aiInput}
          onChange={(e) => setAiInput(e.target.value)}
          placeholder='Type a sale naturally, e.g. "2 cartons Milo and 3 rice for Musa, paid 15k transfer + 5k cash"'
          className="flex-1 rounded-lg border border-blue-200 dark:border-blue-800 bg-white dark:bg-gray-900 px-3 py-2 text-xs sm:text-sm text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
        />
        <Button type="submit" size="sm" disabled={aiDrafting} className="bg-blue-600 hover:bg-blue-700 text-white shrink-0">
          {aiDrafting ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <Sparkles className="w-3.5 h-3.5 mr-1.5" />}
          {aiDrafting ? 'Drafting...' : 'Draft Cart'}
        </Button>
      </form>

      {aiNotes.length > 0 && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/20 p-3 text-xs text-amber-800 dark:text-amber-300">
          <p className="font-semibold mb-1">Please check before completing:</p>
          <ul className="list-disc pl-4 space-y-0.5">
            {aiNotes.map((n, idx) => (
              <li key={idx}>{n}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Completed Sale Success Card */}
      {completedSale && (
        <div className="mb-5 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">
                  {completedSale.queued ? 'Sale Queued Offline' : `Sale #${completedSale.orderId} Recorded`}
                </h2>
                <p className="text-sm text-gray-600 dark:text-gray-300 mt-0.5">
                  Total: <span className="font-semibold">{formatNGN(completedSale.total)}</span>
                  {' · '}Paid: <span className="font-semibold text-emerald-700 dark:text-emerald-400">{formatNGN(completedSale.amountPaid)}</span>
                  {completedSale.outstanding > 0 && (
                    <>
                      {' · '}Balance: <span className="font-semibold text-amber-700 dark:text-amber-400">{formatNGN(completedSale.outstanding)}</span>
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {!completedSale.queued && (
                <Link
                  href={`/sales/${completedSale.orderId}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-xs font-medium text-gray-800 dark:text-gray-200 hover:bg-gray-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Receipt &amp; Print
                </Link>
              )}
              {completedSale.customerPhone && (() => {
                const url = waLink(
                  completedSale.customerPhone,
                  receiptMessage({
                    shop: { name: shopInfo?.name || 'Supashop', address: shopInfo?.address },
                    orderId: completedSale.orderId,
                    customerName: completedSale.customerName,
                    items: completedSale.items.map((i) => ({
                      name: i.name,
                      quantity: i.quantity,
                      lineTotal: i.lineTotal,
                    })),
                    total: completedSale.total,
                    amountPaid: completedSale.amountPaid,
                    outstandingBalance: completedSale.outstanding,
                  })
                );
                if (!url) return null;
                return (
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp Receipt
                  </a>
                );
              })()}
              <Button size="sm" onClick={resetRegister} className="bg-blue-600 hover:bg-blue-700 text-white">
                Start Next Sale
                <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Main 2-Column POS Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Product Browser */}
        <div className="lg:col-span-7 space-y-3">
          <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                ref={searchRef}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products by name, category, or barcode..."
                className="pl-9 dark:bg-gray-950"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                    categoryFilter === cat
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="py-16 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-300 dark:border-gray-700 p-10 text-center">
              <Package className="w-8 h-8 text-gray-400 mx-auto mb-2" />
              <p className="text-sm text-gray-500">No products match your search.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
              {filteredProducts.map((product) => {
                const inCart = cart.find((c) => c.product.id === product.id);
                const outOfStock = product.stock <= 0;
                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={outOfStock}
                    onClick={() => addToCart(product)}
                    className={`text-left rounded-xl border p-3 transition-all relative ${
                      outOfStock
                        ? 'opacity-50 cursor-not-allowed border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/50'
                        : inCart
                        ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20 ring-1 ring-blue-500/30'
                        : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 hover:border-blue-300 dark:hover:border-blue-700 hover:shadow-xs'
                    }`}
                  >
                    {inCart && (
                      <span className="absolute top-2 right-2 rounded-full bg-blue-600 text-white text-[10px] font-bold px-2 py-0.5">
                        {formatQty(inCart.quantity)} {inCart.unitMode === 'pack' ? inCart.product.packName || 'pk' : inCart.product.unitLabel}
                      </span>
                    )}
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate pr-12">
                      {product.category}
                    </p>
                    <p className="font-semibold text-sm text-gray-900 dark:text-white line-clamp-2 mt-0.5 min-h-[2.5rem]">
                      {product.name}
                    </p>
                    <div className="mt-2 flex items-end justify-between gap-1">
                      <div>
                        <p className="text-sm font-bold text-blue-600 dark:text-blue-400">
                          {formatNGN(product.price)}
                          <span className="text-[11px] font-normal text-gray-500"> / {product.unitLabel}</span>
                        </p>
                        {product.packSize > 1 && (
                          <p className="text-[10px] text-gray-500 dark:text-gray-400">
                            {product.packName || 'Pack'} ({product.packSize} {product.unitLabel}):{' '}
                            {formatNGN(product.packPrice ?? product.price * product.packSize)}
                          </p>
                        )}
                      </div>
                      <span
                        className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                          product.stock <= 5
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                            : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
                        }`}
                      >
                        {formatQty(product.stock)} {product.unitLabel}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Cart & Payment Checkout */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/40">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                Current Sale ({cart.length} {cart.length === 1 ? 'item' : 'items'})
              </h2>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs text-rose-600 hover:underline"
              >
                Clear cart
              </button>
            )}
          </div>

          <div className="p-4 space-y-4">
            {/* Cart Items */}
            {cart.length === 0 ? (
              <div className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                Tap products on the left or scan a barcode to start a sale.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[280px] overflow-y-auto pr-1">
                {cart.map((item) => {
                  const step = item.unitMode === 'pack' ? 1 : item.product.allowDecimalQty ? 0.5 : 1;
                  return (
                  <div
                    key={item.product.id}
                    className="rounded-xl border border-gray-100 dark:border-gray-800 p-2.5 bg-gray-50/60 dark:bg-gray-800/30 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                          {item.product.name}
                        </p>
                        <p className="text-xs text-gray-500">
                          {item.unitMode === 'pack'
                            ? `${formatNGN(item.product.packPrice ?? item.product.price * item.product.packSize)} / ${item.product.packName || 'pack'}`
                            : `${formatNGN(item.product.price)} / ${item.product.unitLabel}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-sm font-bold text-gray-900 dark:text-white">
                          {formatNGN(getLineTotal(item))}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.product.id)}
                          className="text-gray-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-0.5">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.product.id, -step)}
                          className="p-1 hover:bg-gray-100 dark:hover:bg-gray-800 rounded"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          min="0.01"
                          step={item.product.allowDecimalQty && item.unitMode === 'piece' ? '0.01' : '1'}
                          value={item.quantity}
                          onChange={(e) => setCartQtyExact(item.product.id, e.target.value)}
                          className="w-16 text-center text-xs font-semibold bg-transparent focus:outline-none"
                        />
                        <span className="text-[11px] text-gray-400 pr-1">
                          {item.unitMode === 'pack' ? item.product.packName || 'pk' : item.product.unitLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.product.id, step)}
                          className="p-1 hover:bg-gray-100 dark:hover:bg-gray-800 rounded"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {item.product.packSize > 1 && (
                        <div className="inline-flex rounded-lg bg-gray-200/70 dark:bg-gray-800 p-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setCartUnitMode(item.product.id, 'piece')}
                            className={`px-2 py-0.5 rounded font-medium ${
                              item.unitMode === 'piece'
                                ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white'
                                : 'text-gray-500'
                            }`}
                          >
                            {item.product.unitLabel}
                          </button>
                          <button
                            type="button"
                            onClick={() => setCartUnitMode(item.product.id, 'pack')}
                            className={`px-2 py-0.5 rounded font-medium ${
                              item.unitMode === 'pack'
                                ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white'
                                : 'text-gray-500'
                            }`}
                          >
                            {item.product.packName || 'Pack'} ({item.product.packSize})
                          </button>
                        </div>
                      )}

                      {canGiveDiscount && (
                        <div className="flex items-center gap-1 text-xs">
                          <span className="text-gray-500">Disc%</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={item.discountPercent || ''}
                            onChange={(e) => setCartDiscount(item.product.id, Number(e.target.value))}
                            placeholder="0"
                            className="w-12 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-1.5 py-0.5 text-xs text-right"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}

            {/* Customer Selector */}
            <div className="border-t border-gray-100 dark:border-gray-800 pt-3">
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1.5">
                Customer (optional for walk-in, recommended for credit)
              </label>
              <CustomerSearchSelect
                selectedCustomer={selectedCustomer}
                onSelectCustomer={setSelectedCustomer}
              />
              {redemptionEnabled && (
                <div className="mt-2 rounded-lg bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900/50 p-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="text-purple-800 dark:text-purple-200">
                    Redeem points ({customerPoints} avail, max {maxRedeemablePoints})
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={maxRedeemablePoints}
                    value={pointsToRedeem || ''}
                    onChange={(e) =>
                      setPointsToRedeem(
                        Math.min(maxRedeemablePoints, Math.max(0, Math.floor(Number(e.target.value) || 0)))
                      )
                    }
                    className="w-20 rounded border border-purple-300 dark:border-purple-800 bg-white dark:bg-gray-900 px-2 py-1 text-right"
                    placeholder="0"
                  />
                </div>
              )}
            </div>

            {/* Payment Mode */}
            <div className="border-t border-gray-100 dark:border-gray-800 pt-3 space-y-3">
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-gray-100 dark:bg-gray-800 p-1 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setPaymentType('full')}
                  className={`py-1.5 rounded-md transition-colors ${
                    paymentType === 'full'
                      ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-xs'
                      : 'text-gray-500'
                  }`}
                >
                  Paid Now
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentType('installment')}
                  className={`py-1.5 rounded-md transition-colors ${
                    paymentType === 'installment'
                      ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-xs'
                      : 'text-gray-500'
                  }`}
                >
                  Part Pay
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPaymentType('credit');
                    setInstallments([]);
                  }}
                  className={`py-1.5 rounded-md transition-colors ${
                    paymentType === 'credit'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-gray-500'
                  }`}
                >
                  Pay Later
                </button>
              </div>

              {paymentType !== 'full' && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 p-2.5 space-y-1.5">
                  <label className="block text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                    Agreed Payment Due Date (for due alerts)
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      type="date"
                      value={creditDueDate}
                      onChange={(e) => setCreditDueDate(e.target.value)}
                      className="rounded-md border border-amber-200 dark:border-amber-700 bg-white dark:bg-gray-900 px-2 py-1 text-xs text-gray-800 dark:text-white"
                    />
                    {[
                      { label: '1d', days: 1 },
                      { label: '3d', days: 3 },
                      { label: '7d', days: 7 },
                      { label: '14d', days: 14 },
                      { label: '30d', days: 30 },
                    ].map((preset) => (
                      <button
                        key={preset.days}
                        type="button"
                        onClick={() => {
                          const d = new Date();
                          d.setDate(d.getDate() + preset.days);
                          setCreditDueDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
                        }}
                        className="rounded border border-amber-200 dark:border-amber-700 bg-white dark:bg-gray-900 px-2 py-1 text-[11px] font-medium text-amber-800 dark:text-amber-200 hover:bg-amber-100"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  {paymentType === 'credit' && (
                    <p className="text-[11px] text-amber-800 dark:text-amber-300">
                      ₦0 paid upfront · {selectedCustomer ? selectedCustomer.name : 'Select a company above'} will be billed {formatNGN(grandTotal)}.
                    </p>
                  )}
                </div>
              )}

              {paymentType === 'full' ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'cash', label: 'Cash', icon: Banknote },
                        { id: 'bank_transfer', label: 'Transfer', icon: Landmark },
                        { id: 'card', label: 'POS / Card', icon: CreditCard },
                      ] as const
                    ).map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPaymentMethod(id)}
                        className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 px-2 text-xs font-semibold transition-colors ${
                          paymentMethod === id
                            ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                            : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {label}
                      </button>
                    ))}
                  </div>

                  {paymentMethod === 'bank_transfer' && (
                    <div className="rounded-xl border border-blue-100 dark:border-blue-900/40 bg-blue-50/40 dark:bg-blue-950/20 p-3 space-y-2">
                      <Input
                        value={transferNotes}
                        onChange={(e) => setTransferNotes(e.target.value)}
                        placeholder="Sender name / Bank / Transfer ref (for reconciliation)"
                        className="text-xs h-8 bg-white dark:bg-gray-900"
                      />
                      <label className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300 cursor-pointer rounded-lg border border-dashed border-gray-300 dark:border-gray-700 px-3 py-2 bg-white dark:bg-gray-900">
                        <span className="flex items-center gap-1.5 truncate">
                          <Upload className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          {transferProof ? transferProof.name : 'Attach transfer screenshot (optional)'}
                        </span>
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          className="hidden"
                          onChange={(e) => setTransferProof(e.target.files?.[0] || null)}
                        />
                        {transferProof && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              setTransferProof(null);
                            }}
                            className="text-rose-500"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </label>
                    </div>
                  )}
                </div>
              ) : paymentType === 'installment' ? (
                <div className="space-y-2.5 rounded-xl border border-gray-200 dark:border-gray-800 p-3 bg-gray-50/50 dark:bg-gray-800/30">
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      type="number"
                      min={0}
                      value={instAmount}
                      onChange={(e) => setInstAmount(e.target.value)}
                      placeholder={`Amount (max ${Math.round(outstandingBalance)})`}
                      className="text-xs h-8 bg-white dark:bg-gray-900"
                    />
                    <select
                      value={instMethod}
                      onChange={(e) => setInstMethod(e.target.value as PaymentMethod)}
                      className="rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 text-xs h-8"
                    >
                      <option value="cash">Cash</option>
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="card">POS / Card</option>
                    </select>
                  </div>
                  {instMethod === 'bank_transfer' && (
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        value={instNotes}
                        onChange={(e) => setInstNotes(e.target.value)}
                        placeholder="Sender / reference"
                        className="text-xs h-8 bg-white dark:bg-gray-900"
                      />
                      <label className="flex items-center justify-center gap-1 rounded-md border border-dashed border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-[11px] px-2 h-8 cursor-pointer truncate">
                        <Upload className="w-3 h-3 shrink-0" />
                        {instProof ? instProof.name : 'Receipt'}
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          className="hidden"
                          onChange={(e) => setInstProof(e.target.files?.[0] || null)}
                        />
                      </label>
                    </div>
                  )}
                  <Button type="button" variant="outline" size="sm" onClick={handleAddInstallment} className="w-full h-8 text-xs">
                    + Add Payment Part
                  </Button>

                  {installments.length > 0 && (
                    <div className="space-y-1 pt-1">
                      {installments.map((inst, idx) => (
                        <div key={idx} className="flex items-center justify-between text-xs bg-white dark:bg-gray-900 rounded px-2.5 py-1.5 border border-gray-100 dark:border-gray-800">
                          <span>
                            <strong>{formatNGN(Number(inst.amount))}</strong> · {inst.paymentMethod.replace('_', ' ')}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setInstallments((prev) => prev.filter((_, i) => i !== idx));
                              setInstallmentProofs((prev) => prev.filter((_, i) => i !== idx));
                            }}
                            className="text-rose-500"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex justify-between text-xs pt-1 text-gray-600 dark:text-gray-400">
                    <span>Paid now: <strong>{formatNGN(paidInInstallments)}</strong></span>
                    <span className={outstandingBalance > 0 ? 'text-amber-600 font-semibold' : 'text-emerald-600 font-semibold'}>
                      Debt: {formatNGN(outstandingBalance)}
                    </span>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Totals & Checkout CTA */}
            <div className="border-t border-gray-200 dark:border-gray-800 pt-3 space-y-2">
              {redemptionDiscount > 0 && (
                <div className="flex justify-between text-xs text-purple-600">
                  <span>Loyalty discount</span>
                  <span>- {formatNGN(redemptionDiscount)}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Total Due</span>
                <span className="text-2xl font-bold text-gray-900 dark:text-white">
                  {formatNGN(grandTotal)}
                </span>
              </div>

              <Button
                type="button"
                disabled={submitting || cart.length === 0}
                onClick={handleCheckout}
                className="w-full h-11 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                    Recording Sale...
                  </>
                ) : (
                  `Complete Sale · ${formatNGN(grandTotal)}`
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>

      <BarcodeScanner open={scannerOpen} onScan={handleBarcodeScan} onClose={() => setScannerOpen(false)} />
    </div>
  );
}
