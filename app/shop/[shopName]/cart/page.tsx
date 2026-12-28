'use client';
import { useCart } from '../../_context/CartContext';
import { Trash2, ArrowRight, Minus, Plus, User, LogIn, ShoppingBag, Copy, Check, Landmark, Banknote, CreditCard } from 'lucide-react';
import Link from 'next/link';
import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';

interface StorefrontShopConfig {
    name: string;
    supportsBankTransfer: boolean;
    transferBankName?: string | null;
    transferAccountName?: string | null;
    transferAccountNumber?: string | null;
}

export default function CartPage() {
    const { items, removeItem, updateQuantity, setExactQuantity, total, clearCart } = useCart();
    const params = useParams<{ shopName: string | string[] }>();
    const shopName = Array.isArray(params.shopName) ? params.shopName[0] : params.shopName;
    const router = useRouter();

    const [note, setNote] = useState('');
    const [deliveryAddress, setDeliveryAddress] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [customerInfo, setCustomerInfo] = useState<{ id: string; name: string; email: string } | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [shopConfig, setShopConfig] = useState<StorefrontShopConfig | null>(null);
    const [copiedAcct, setCopiedAcct] = useState(false);

    // Quick guest checkout fields
    const [guestName, setGuestName] = useState('');
    const [guestPhone, setGuestPhone] = useState('');
    const [guestEmail, setGuestEmail] = useState('');

    // Payment info state
    const [paymentType, setPaymentType] = useState<'full' | 'installment'>('full');
    const [paymentMethod, setPaymentMethod] = useState<'cash' | 'bank_transfer' | 'card'>('cash');
    const [initialPayment, setInitialPayment] = useState<number | ''>('');

    useEffect(() => {
        const token = localStorage.getItem('customer_token');
        const customerId = localStorage.getItem('customer_id');

        if (token && customerId) {
            fetch(`/api/auth/customer/me`, {
                headers: { 'Authorization': `Bearer ${token}` }
            })
                .then(res => res.ok ? res.json() : null)
                .then(data => {
                    if (data) {
                        setCustomerInfo(data.customer);
                        setIsAuthenticated(true);
                    }
                })
                .catch(() => { })
                .finally(() => setIsLoading(false));
        } else {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        if (!shopName) return;

        fetch(`/api/storefront/${encodeURIComponent(shopName)}`)
            .then(async (res) => {
                if (!res.ok) {
                    setShopConfig({ name: shopName, supportsBankTransfer: false });
                    return null;
                }
                return res.json();
            })
            .then(data => {
                if (!data) return;
                const supports = Boolean(data.supportsBankTransfer);
                setShopConfig({
                    name: data.name,
                    supportsBankTransfer: supports,
                    transferBankName: data.transferBankName || null,
                    transferAccountName: data.transferAccountName || null,
                    transferAccountNumber: data.transferAccountNumber || null,
                });
                if (supports) {
                    setPaymentMethod('bank_transfer');
                }
            })
            .catch(() => {
                setShopConfig({ name: shopName, supportsBankTransfer: false });
            });
    }, [shopName]);

    useEffect(() => {
        if (paymentType === 'installment') {
            if (!shopConfig?.supportsBankTransfer) {
                setPaymentType('full');
                setPaymentMethod('cash');
                setInitialPayment('');
                return;
            }
            if (paymentMethod !== 'bank_transfer') {
                setPaymentMethod('bank_transfer');
            }
        }
    }, [paymentMethod, paymentType, shopConfig?.supportsBankTransfer]);

    const copyAccountNumber = async () => {
        if (!shopConfig?.transferAccountNumber) return;
        try {
            await navigator.clipboard.writeText(shopConfig.transferAccountNumber);
            setCopiedAcct(true);
            toast.success('Account number copied');
            setTimeout(() => setCopiedAcct(false), 2000);
        } catch {
            toast.error('Unable to copy');
        }
    };

    const handleSubmitOrder = async (e: React.FormEvent) => {
        e.preventDefault();
        if (items.length === 0) return;

        if (!isAuthenticated) {
            if (!guestName.trim() || !guestPhone.trim()) {
                toast.error('Please enter your name and phone number to complete checkout');
                return;
            }
        }

        if (paymentType === 'installment' && !shopConfig?.supportsBankTransfer) {
            toast.error('Installment orders require bank transfer details from the shop');
            return;
        }

        if (paymentType === 'installment' && (!initialPayment || Number(initialPayment) <= 0 || Number(initialPayment) > total)) {
            toast.error('Enter a valid initial payment amount');
            return;
        }

        setIsSubmitting(true);
        try {
            const token = localStorage.getItem('customer_token');
            const response = await fetch('/api/sales/online', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({
                    shopName,
                    items: items.map(i => ({
                        productId: i.productId,
                        quantity: i.quantity,
                        price: i.price,
                        unitMode: i.unitMode,
                        packQuantity: i.unitMode === 'pack' ? i.unitQuantity : undefined,
                    })),
                    ...(isAuthenticated && customerInfo
                        ? { customerId: customerInfo.id }
                        : {
                            customer: {
                                name: guestName.trim(),
                                phone: guestPhone.trim(),
                                email: guestEmail.trim() || undefined,
                            },
                        }),
                    deliveryAddress: deliveryAddress.trim() || undefined,
                    deliveryRecipient: isAuthenticated ? customerInfo?.name : guestName.trim(),
                    note,
                    paymentType,
                    paymentMethod,
                    amountPaid: paymentType === 'installment' ? initialPayment : 0,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to place order');
            }

            clearCart();
            toast.success('Order placed! Upload your transfer receipt on the next screen if paying by transfer.');
            router.push(`/shop/${shopName}/order/${data.orderId}`);
        } catch (error) {
            console.error(error);
            toast.error(error instanceof Error ? error.message : 'Failed to place order. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem('customer_token');
        localStorage.removeItem('customer_id');
        setIsAuthenticated(false);
        setCustomerInfo(null);
        toast.success('Signed out');
    };

    const formatPrice = (price: number) => {
        return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(price);
    };

    const quantityLabel = (item: typeof items[number]) => {
        const unit = item.unitLabel || 'pcs';
        if (item.unitMode === 'pack') {
            return `${item.unitQuantity} ${item.packName || 'pack'}${item.unitQuantity === 1 ? '' : 's'} × ${item.packSize} ${unit}`;
        }
        return `${item.unitQuantity} ${unit}`;
    };

    const lineTotal = (item: typeof items[number]) => item.unitMode === 'pack'
        ? item.unitQuantity * (item.packPrice ?? item.price * Math.max(1, item.packSize || 1))
        : item.quantity * item.price;

    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-20">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 dark:border-blue-400"></div>
            </div>
        );
    }

    if (items.length === 0) {
        return (
            <div className="text-center py-20 flex flex-col items-center px-4">
                <div className="w-20 h-20 bg-gray-100 dark:bg-gray-800 rounded-full flex items-center justify-center mb-6">
                    <ShoppingBag className="w-10 h-10 text-gray-400 dark:text-gray-500" />
                </div>
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Your cart is empty</h2>
                <p className="text-gray-500 dark:text-gray-400 mb-6">Looks like you haven&apos;t added anything yet.</p>
                <Button asChild>
                    <Link href={`/shop/${shopName}`}>
                        <ArrowRight className="w-4 h-4 mr-2" />
                        Continue Shopping
                    </Link>
                </Button>
            </div>
        );
    }

    return (
        <div className="max-w-5xl mx-auto px-4">
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white mb-6">Checkout &amp; Cart</h1>

            <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
                {/* Cart Items */}
                <div className="flex-1 space-y-3">
                    {items.map((item) => {
                        const unit = item.unitLabel || 'pcs';
                        const isDecimal = item.unitMode !== 'pack' && Boolean(item.allowDecimalQty || unit.toLowerCase() === 'kg');
                        const step = isDecimal ? 0.5 : 1;
                        return (
                        <div key={item.id} className="bg-white dark:bg-gray-800 p-3.5 sm:p-4 rounded-xl border border-gray-200 dark:border-gray-700 shadow-xs">
                            <div className="flex gap-3 sm:gap-4 items-start sm:items-center">
                                <div className="bg-blue-50 dark:bg-blue-900/30 rounded-lg w-14 h-14 sm:w-16 sm:h-16 flex-shrink-0 flex items-center justify-center">
                                    <ShoppingBag className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                                </div>

                                <div className="flex-1 min-w-0">
                                    <h3 className="font-semibold text-gray-900 dark:text-white text-sm sm:text-base truncate">
                                        {item.name}
                                    </h3>
                                    <p className="text-blue-600 dark:text-blue-400 font-medium text-xs sm:text-sm mt-0.5">
                                        {formatPrice(item.unitMode === 'pack' ? (item.packPrice ?? item.price * Math.max(1, item.packSize || 1)) : item.price)}
                                        {item.unitMode === 'pack' ? ` / ${item.packName || 'pack'}` : ` / ${unit}`}
                                    </p>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                        {quantityLabel(item)} · Subtotal: <strong className="text-gray-900 dark:text-white">{formatPrice(lineTotal(item))}</strong>
                                    </p>

                                    <div className="flex items-center justify-between mt-3 sm:hidden">
                                        <div className="flex items-center gap-2">
                                            <Button variant="outline" size="icon" className="h-8 w-8 rounded-full dark:border-gray-600" onClick={() => updateQuantity(item.id, -step)}>
                                                <Minus className="w-3 h-3" />
                                            </Button>
                                            <input
                                                type="number"
                                                step={isDecimal ? 'any' : '1'}
                                                min={isDecimal ? 0.001 : 1}
                                                max={item.stock}
                                                value={item.unitQuantity}
                                                onChange={(e) => {
                                                    const v = Number(e.target.value);
                                                    if (Number.isFinite(v) && v > 0) setExactQuantity(item.id, v);
                                                }}
                                                className="w-20 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 px-2 py-1 text-center text-sm font-medium dark:text-white"
                                            />
                                            <Button variant="outline" size="icon" className="h-8 w-8 rounded-full dark:border-gray-600" onClick={() => updateQuantity(item.id, step)}>
                                                <Plus className="w-3 h-3" />
                                            </Button>
                                        </div>
                                        <Button variant="ghost" size="sm" onClick={() => removeItem(item.id)} className="text-red-500">
                                            <Trash2 className="w-4 h-4" />
                                        </Button>
                                    </div>
                                </div>

                                <div className="hidden sm:flex items-center gap-2">
                                    <Button variant="outline" size="icon" className="h-8 w-8 rounded-full dark:border-gray-600" onClick={() => updateQuantity(item.id, -step)}>
                                        <Minus className="w-3 h-3" />
                                    </Button>
                                    <div className="relative">
                                        <input
                                            type="number"
                                            step={isDecimal ? 'any' : '1'}
                                            min={isDecimal ? 0.001 : 1}
                                            max={item.stock}
                                            value={item.unitQuantity}
                                            onChange={(e) => {
                                                const v = Number(e.target.value);
                                                if (Number.isFinite(v) && v > 0) setExactQuantity(item.id, v);
                                            }}
                                            className="w-24 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 px-2 pr-8 py-1 text-center text-sm font-medium dark:text-white"
                                        />
                                        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-medium text-gray-400">
                                            {item.unitMode === 'pack' ? 'pk' : unit}
                                        </span>
                                    </div>
                                    <Button variant="outline" size="icon" className="h-8 w-8 rounded-full dark:border-gray-600" onClick={() => updateQuantity(item.id, step)}>
                                        <Plus className="w-3 h-3" />
                                    </Button>
                                </div>

                                <Button variant="ghost" size="icon" onClick={() => removeItem(item.id)} className="hidden sm:flex text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20">
                                    <Trash2 className="w-4 h-4" />
                                </Button>
                            </div>
                        </div>
                        );
                    })}
                </div>

                {/* Checkout Panel */}
                <div className="w-full lg:w-[380px] flex-shrink-0">
                    <form onSubmit={handleSubmitOrder} className="bg-white dark:bg-gray-800 p-5 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-sm lg:sticky lg:top-24 space-y-5">
                        <div>
                            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-3">Order Summary</h3>
                            <div className="space-y-2 text-sm">
                                <div className="flex justify-between">
                                    <span className="text-gray-600 dark:text-gray-400">
                                        Lines ({items.length} item{items.length === 1 ? '' : 's'})
                                    </span>
                                    <span className="font-medium text-gray-900 dark:text-white">{formatPrice(total)}</span>
                                </div>
                                <div className="flex justify-between text-lg font-bold pt-2 border-t border-gray-200 dark:border-gray-700">
                                    <span className="text-gray-900 dark:text-white">Total</span>
                                    <span className="text-blue-600 dark:text-blue-400">{formatPrice(total)}</span>
                                </div>
                            </div>
                        </div>

                        {/* Customer Info (Fast Guest Checkout OR Signed-In Profile) */}
                        <div className="space-y-3 border-t border-gray-200 dark:border-gray-700 pt-4">
                            {isAuthenticated && customerInfo ? (
                                <div className="p-3 bg-emerald-50 dark:bg-emerald-900/20 rounded-xl border border-emerald-200 dark:border-emerald-800 flex items-center gap-3">
                                    <div className="w-9 h-9 bg-emerald-100 dark:bg-emerald-800 rounded-full flex items-center justify-center flex-shrink-0">
                                        <User className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="font-semibold text-gray-900 dark:text-white text-sm truncate">{customerInfo.name}</p>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{customerInfo.email}</p>
                                    </div>
                                    <Button type="button" variant="ghost" size="sm" onClick={handleLogout} className="text-xs px-2">
                                        Switch
                                    </Button>
                                </div>
                            ) : (
                                <div className="space-y-2.5">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-sm font-semibold text-gray-900 dark:text-white">Your Details</h4>
                                        <Link href={`/shop/${shopName}/signin`} className="text-xs font-medium text-blue-600 hover:underline inline-flex items-center gap-1">
                                            <LogIn className="w-3 h-3" />
                                            Have an account? Sign in
                                        </Link>
                                    </div>
                                    <Input
                                        required
                                        value={guestName}
                                        onChange={(e) => setGuestName(e.target.value)}
                                        placeholder="Full name *"
                                        className="h-9 text-sm"
                                    />
                                    <Input
                                        required
                                        type="tel"
                                        value={guestPhone}
                                        onChange={(e) => setGuestPhone(e.target.value)}
                                        placeholder="Phone / WhatsApp number *"
                                        className="h-9 text-sm"
                                    />
                                    <Input
                                        type="email"
                                        value={guestEmail}
                                        onChange={(e) => setGuestEmail(e.target.value)}
                                        placeholder="Email (optional)"
                                        className="h-9 text-sm"
                                    />
                                </div>
                            )}

                            <Input
                                value={deliveryAddress}
                                onChange={(e) => setDeliveryAddress(e.target.value)}
                                placeholder="Delivery address or 'Store Pickup' (optional)"
                                className="h-9 text-sm"
                            />
                        </div>

                        {/* Payment Options */}
                        <div className="space-y-3 border-t border-gray-200 dark:border-gray-700 pt-4">
                            <h4 className="text-sm font-semibold text-gray-900 dark:text-white">How would you like to pay?</h4>

                            <div className="grid grid-cols-3 gap-2">
                                {shopConfig?.supportsBankTransfer && (
                                    <button
                                        type="button"
                                        onClick={() => setPaymentMethod('bank_transfer')}
                                        className={`flex flex-col items-center gap-1 rounded-xl border py-2 px-1 text-xs font-semibold transition-colors ${
                                            paymentMethod === 'bank_transfer'
                                                ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                                                : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                                        }`}
                                    >
                                        <Landmark className="w-4 h-4" />
                                        Transfer
                                    </button>
                                )}
                                <button
                                    type="button"
                                    disabled={paymentType === 'installment'}
                                    onClick={() => setPaymentMethod('cash')}
                                    className={`flex flex-col items-center gap-1 rounded-xl border py-2 px-1 text-xs font-semibold transition-colors ${
                                        paymentMethod === 'cash'
                                            ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                                            : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                                    } disabled:opacity-40`}
                                >
                                    <Banknote className="w-4 h-4" />
                                    Cash
                                </button>
                                <button
                                    type="button"
                                    disabled={paymentType === 'installment'}
                                    onClick={() => setPaymentMethod('card')}
                                    className={`flex flex-col items-center gap-1 rounded-xl border py-2 px-1 text-xs font-semibold transition-colors ${
                                        paymentMethod === 'card'
                                            ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                                            : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                                    } disabled:opacity-40`}
                                >
                                    <CreditCard className="w-4 h-4" />
                                    Card / POS
                                </button>
                            </div>

                            {shopConfig?.supportsBankTransfer && (
                                <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-gray-100 dark:bg-gray-700 p-1 text-xs font-medium">
                                    <button
                                        type="button"
                                        onClick={() => setPaymentType('full')}
                                        className={`py-1.5 rounded-md ${paymentType === 'full' ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-white shadow-xs' : 'text-gray-500 dark:text-gray-300'}`}
                                    >
                                        Pay Full Amount
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setPaymentType('installment');
                                            setPaymentMethod('bank_transfer');
                                        }}
                                        className={`py-1.5 rounded-md ${paymentType === 'installment' ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-white shadow-xs' : 'text-gray-500 dark:text-gray-300'}`}
                                    >
                                        Part / Installment
                                    </button>
                                </div>
                            )}

                            {/* Inline Shop Bank Transfer Details */}
                            {paymentMethod === 'bank_transfer' && shopConfig?.supportsBankTransfer && (
                                <div className="rounded-xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 p-3 space-y-1.5 text-xs">
                                    <p className="font-semibold text-blue-900 dark:text-blue-200">Shop Bank Account</p>
                                    <p className="text-gray-700 dark:text-gray-300">
                                        {shopConfig.transferBankName} · {shopConfig.transferAccountName}
                                    </p>
                                    <div className="flex items-center justify-between gap-2 pt-1">
                                        <span className="font-mono text-sm font-bold text-gray-900 dark:text-white">
                                            {shopConfig.transferAccountNumber}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={copyAccountNumber}
                                            className="inline-flex items-center gap-1 rounded-md bg-white dark:bg-gray-900 border border-blue-200 dark:border-blue-700 px-2 py-1 text-[11px] font-semibold text-blue-700 dark:text-blue-300"
                                        >
                                            {copiedAcct ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                            {copiedAcct ? 'Copied' : 'Copy'}
                                        </button>
                                    </div>
                                    <p className="text-[11px] text-blue-800/80 dark:text-blue-300/80 pt-1">
                                        After clicking Place Order, you can upload your transfer receipt immediately.
                                    </p>
                                </div>
                            )}

                            {paymentType === 'installment' && (
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-gray-700 dark:text-gray-300">Initial Deposit Amount (₦)</Label>
                                    <Input
                                        type="number"
                                        value={initialPayment}
                                        onChange={(e) => setInitialPayment(e.target.value ? Number(e.target.value) : '')}
                                        placeholder="Enter amount transferring now"
                                        max={total}
                                        className="h-9 text-sm"
                                    />
                                    {initialPayment && (
                                        <p className="text-xs text-amber-600 dark:text-amber-400">
                                            Remaining balance: {formatPrice(Math.max(0, total - Number(initialPayment)))}
                                        </p>
                                    )}
                                </div>
                            )}

                            <textarea
                                id="note"
                                value={note}
                                onChange={e => setNote(e.target.value)}
                                className="flex min-h-[60px] w-full rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-xs sm:text-sm text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                                placeholder="Special delivery or order instructions (optional)..."
                            />
                        </div>

                        <Button
                            type="submit"
                            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                            size="lg"
                            disabled={isSubmitting}
                        >
                            {isSubmitting ? 'Placing Order...' : `Place Order · ${formatPrice(total)}`}
                        </Button>
                    </form>
                </div>
            </div>
        </div>
    );
}
