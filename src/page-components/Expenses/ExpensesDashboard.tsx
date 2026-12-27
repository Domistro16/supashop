'use client';

import { useEffect, useMemo, useState } from 'react';
import api, { Expense } from '@/lib/api';
import { useUser } from '@/context/UserContext';
import toast from 'react-hot-toast';
import {
    Plus,
    Trash2,
    Receipt,
    Loader2,
    RefreshCw,
    X,
    Banknote,
    Landmark,
    CreditCard,
    CheckCircle2,
} from 'lucide-react';

const COMMON_CATEGORIES = [
    'Transport',
    'Utilities',
    'Fuel / Generator',
    'Rent',
    'Salaries',
    'Supplies',
    'Repairs',
    'Marketing',
    'Bank Charges',
    'Delivery / Logistics',
    'Other',
];

const formatCurrency = (n: number) =>
    new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n);

const formatDate = (s: string) =>
    new Date(s).toLocaleDateString('en-NG', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });

function methodBadge(method?: string) {
    if (method === 'bank_transfer') {
        return { label: 'Bank Transfer', cls: 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' };
    }
    if (method === 'card') {
        return { label: 'Card / POS', cls: 'bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300' };
    }
    return { label: 'Cash (Till)', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' };
}

export default function ExpensesDashboard() {
    const { currentShop } = useUser();
    const [expenses, setExpenses] = useState<Expense[]>([]);
    const [total, setTotal] = useState(0);
    const [cashTotal, setCashTotal] = useState(0);
    const [bankTotal, setBankTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [showAdd, setShowAdd] = useState(false);
    const [categoryFilter, setCategoryFilter] = useState('');
    const [methodFilter, setMethodFilter] = useState('');
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');

    const load = async () => {
        setLoading(true);
        try {
            const res = await api.expenses.getAll({
                from: fromDate || undefined,
                to: toDate || undefined,
                category: categoryFilter || undefined,
                paymentMethod: methodFilter || undefined,
            });
            setExpenses(res.expenses);
            setTotal(res.total);
            setCashTotal(res.cashTotal ?? 0);
            setBankTotal((res.bankTotal ?? 0) + (res.cardTotal ?? 0));
        } catch (err: any) {
            toast.error(err.message || 'Failed to load expenses');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, [currentShop?.id]);

    const byCategory = useMemo(() => {
        const map = new Map<string, number>();
        for (const e of expenses) {
            map.set(e.category, (map.get(e.category) || 0) + Number(e.amount));
        }
        return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
    }, [expenses]);

    const handleDelete = async (id: string) => {
        if (!confirm('Delete this expense? This cannot be undone.')) return;
        try {
            await api.expenses.delete(id);
            toast.success('Expense deleted');
            load();
        } catch (err: any) {
            toast.error(err.message || 'Failed to delete');
        }
    };

    return (
        <div className="px-2 sm:px-4 py-4 max-w-7xl mx-auto">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                        <Receipt className="w-6 h-6 text-blue-600" />
                        Expenses
                    </h1>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                        Separate Cash Till outflows from Bank Transfers so your daily cashbook and P&amp;L stay accurate.
                    </p>
                </div>
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={load}
                        className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800"
                    >
                        <RefreshCw className="w-4 h-4" />
                        Refresh
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowAdd(true)}
                        className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                    >
                        <Plus className="w-4 h-4" />
                        Add Expense
                    </button>
                </div>
            </div>

            {/* Summary */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-5">
                <SummaryCard label="Total Outflows" value={formatCurrency(total)} highlight />
                <SummaryCard label="Paid from Cash Till" value={formatCurrency(cashTotal)} />
                <SummaryCard label="Paid via Bank / Card" value={formatCurrency(bankTotal)} />
                <SummaryCard
                    label="Top Category"
                    value={byCategory[0] ? `${byCategory[0][0]} (${formatCurrency(byCategory[0][1])})` : '—'}
                />
            </div>

            {/* Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 mb-4">
                <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="px-3 py-2 text-sm border border-gray-200 dark:border-gray-800 rounded-lg bg-white dark:bg-white/[0.03] text-gray-800 dark:text-white/90"
                >
                    <option value="">All categories</option>
                    {COMMON_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                    ))}
                </select>
                <select
                    value={methodFilter}
                    onChange={(e) => setMethodFilter(e.target.value)}
                    className="px-3 py-2 text-sm border border-gray-200 dark:border-gray-800 rounded-lg bg-white dark:bg-white/[0.03] text-gray-800 dark:text-white/90"
                >
                    <option value="">All payment methods</option>
                    <option value="cash">Cash (Till)</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="card">Card / POS</option>
                </select>
                <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="px-3 py-2 text-sm border border-gray-200 dark:border-gray-800 rounded-lg bg-white dark:bg-white/[0.03] text-gray-800 dark:text-white/90"
                />
                <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="px-3 py-2 text-sm border border-gray-200 dark:border-gray-800 rounded-lg bg-white dark:bg-white/[0.03] text-gray-800 dark:text-white/90"
                />
                <button
                    type="button"
                    onClick={load}
                    className="px-3 py-2 text-sm font-medium text-white bg-gray-900 dark:bg-white/10 rounded-lg hover:bg-gray-800 dark:hover:bg-white/20"
                >
                    Apply Filters
                </button>
            </div>

            {/* Category chips */}
            {byCategory.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-4">
                    {byCategory.map(([cat, sum]) => (
                        <span
                            key={cat}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 rounded-full"
                        >
                            {cat} · {formatCurrency(sum)}
                        </span>
                    ))}
                </div>
            )}

            {/* Table */}
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden">
                {loading ? (
                    <div className="flex items-center justify-center py-12">
                        <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
                    </div>
                ) : expenses.length === 0 ? (
                    <div className="text-center py-12 px-4">
                        <Receipt className="w-10 h-10 mx-auto text-gray-300 dark:text-gray-700 mb-3" />
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            No expenses yet. Add one to start tracking.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-gray-50 dark:bg-gray-800/50">
                                <tr>
                                    <th className="text-left p-3 font-medium text-gray-600 dark:text-gray-400">Date</th>
                                    <th className="text-left p-3 font-medium text-gray-600 dark:text-gray-400">Category</th>
                                    <th className="text-left p-3 font-medium text-gray-600 dark:text-gray-400">Paid Via</th>
                                    <th className="text-right p-3 font-medium text-gray-600 dark:text-gray-400">Amount</th>
                                    <th className="text-left p-3 font-medium text-gray-600 dark:text-gray-400">Recorded By</th>
                                    <th className="text-left p-3 font-medium text-gray-600 dark:text-gray-400">Note / Ref</th>
                                    <th className="w-12" />
                                </tr>
                            </thead>
                            <tbody>
                                {expenses.map((e) => {
                                    const badge = methodBadge(e.paymentMethod);
                                    return (
                                        <tr
                                            key={e.id}
                                            className="border-t border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50"
                                        >
                                            <td className="p-3 text-gray-700 dark:text-gray-300 whitespace-nowrap">
                                                {formatDate(e.expenseDate)}
                                            </td>
                                            <td className="p-3 text-gray-700 dark:text-gray-300">
                                                <span className="inline-flex items-center px-2 py-0.5 text-xs bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 rounded-full">
                                                    {e.category}
                                                </span>
                                            </td>
                                            <td className="p-3 whitespace-nowrap">
                                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full ${badge.cls}`}>
                                                    {badge.label}
                                                </span>
                                                {e.reconciledAt && (
                                                    <span className="ml-1.5 inline-flex items-center text-[10px] text-emerald-600" title="Matched to bank statement">
                                                        <CheckCircle2 className="w-3 h-3" />
                                                    </span>
                                                )}
                                            </td>
                                            <td className="p-3 text-right font-semibold text-red-600 dark:text-red-400 whitespace-nowrap">
                                                - {formatCurrency(Number(e.amount))}
                                            </td>
                                            <td className="p-3 text-gray-500 dark:text-gray-400">
                                                {e.paidByUser?.name || '—'}
                                            </td>
                                            <td className="p-3 text-gray-500 dark:text-gray-400 max-w-[240px]">
                                                {e.reference && (
                                                    <span className="block text-[11px] font-mono text-gray-600 dark:text-gray-300">
                                                        Ref: {e.reference}
                                                    </span>
                                                )}
                                                {e.note ? (
                                                    <span className="line-clamp-2 text-xs" title={e.note}>
                                                        {e.note}
                                                    </span>
                                                ) : !e.reference ? '—' : null}
                                            </td>
                                            <td className="p-3">
                                                <button
                                                    type="button"
                                                    onClick={() => handleDelete(e.id)}
                                                    className="text-red-500 hover:text-red-700"
                                                    title="Delete"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {showAdd && (
                <AddExpenseModal
                    onClose={() => setShowAdd(false)}
                    onSuccess={() => {
                        setShowAdd(false);
                        load();
                    }}
                />
            )}
        </div>
    );
}

function SummaryCard({
    label,
    value,
    highlight,
}: {
    label: string;
    value: string;
    highlight?: boolean;
}) {
    return (
        <div
            className={`p-4 rounded-xl border ${highlight
                ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800'
                : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800'
                }`}
        >
            <div className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {label}
            </div>
            <div
                className={`text-lg sm:text-xl font-bold mt-1 truncate ${highlight ? 'text-red-700 dark:text-red-300' : 'text-gray-900 dark:text-white'
                    }`}
            >
                {value}
            </div>
        </div>
    );
}

function AddExpenseModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
    const [category, setCategory] = useState('Transport');
    const [customCategory, setCustomCategory] = useState('');
    const [amount, setAmount] = useState<number | ''>('');
    const [paymentMethod, setPaymentMethod] = useState<'cash' | 'bank_transfer' | 'card'>('cash');
    const [reference, setReference] = useState('');
    const [note, setNote] = useState('');
    const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [submitting, setSubmitting] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const finalCategory = category === 'Other' ? customCategory.trim() : category;
        if (!finalCategory) {
            toast.error('Enter a category');
            return;
        }
        if (!amount || amount <= 0) {
            toast.error('Enter a valid amount');
            return;
        }
        try {
            setSubmitting(true);
            await api.expenses.create({
                category: finalCategory,
                amount: Number(amount),
                paymentMethod,
                reference: reference.trim() || undefined,
                note: note.trim() || undefined,
                expenseDate: new Date(expenseDate).toISOString(),
            });
            toast.success('Expense recorded');
            onSuccess();
        } catch (err: any) {
            toast.error(err.message || 'Failed to save');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-[100000] p-4"
            onClick={onClose}
        >
            <div
                className="bg-white dark:bg-gray-900 rounded-2xl shadow-xl border border-gray-200 dark:border-gray-800 p-6 w-full max-w-md max-h-[90vh] overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Record Expense</h2>
                    <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600">
                        <X className="w-5 h-5" />
                    </button>
                </div>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                            Paid From <span className="text-red-500">*</span>
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                            {(
                                [
                                    { id: 'cash', label: 'Cash Till', icon: Banknote },
                                    { id: 'bank_transfer', label: 'Bank Transfer', icon: Landmark },
                                    { id: 'card', label: 'Card / POS', icon: CreditCard },
                                ] as const
                            ).map(({ id, label, icon: Icon }) => (
                                <button
                                    key={id}
                                    type="button"
                                    onClick={() => setPaymentMethod(id)}
                                    className={`flex flex-col items-center gap-1 rounded-xl border py-2 px-2 text-xs font-medium transition-colors ${
                                        paymentMethod === id
                                            ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                                            : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400'
                                    }`}
                                >
                                    <Icon className="w-4 h-4" />
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                            Category <span className="text-red-500">*</span>
                        </label>
                        <select
                            value={category}
                            onChange={(e) => setCategory(e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-800 rounded-lg bg-white dark:bg-white/[0.03] text-gray-800 dark:text-white/90"
                        >
                            {COMMON_CATEGORIES.map((c) => (
                                <option key={c} value={c}>{c}</option>
                            ))}
                        </select>
                        {category === 'Other' && (
                            <input
                                type="text"
                                value={customCategory}
                                onChange={(e) => setCustomCategory(e.target.value.slice(0, 80))}
                                placeholder="Custom category name"
                                className="mt-2 w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-800 rounded-lg bg-white dark:bg-white/[0.03] text-gray-800 dark:text-white/90"
                            />
                        )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                Amount (₦) <span className="text-red-500">*</span>
                            </label>
                            <input
                                type="number"
                                value={amount}
                                min={0}
                                step="0.01"
                                onChange={(e) => setAmount(e.target.value ? Number(e.target.value) : '')}
                                className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-800 rounded-lg bg-white dark:bg-white/[0.03] text-gray-800 dark:text-white/90"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                Date
                            </label>
                            <input
                                type="date"
                                value={expenseDate}
                                onChange={(e) => setExpenseDate(e.target.value)}
                                className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-800 rounded-lg bg-white dark:bg-white/[0.03] text-gray-800 dark:text-white/90"
                            />
                        </div>
                    </div>

                    {paymentMethod !== 'cash' && (
                        <div>
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                Bank Reference / Receipt # <span className="text-gray-400 font-normal">(helps auto-match statements)</span>
                            </label>
                            <input
                                type="text"
                                value={reference}
                                onChange={(e) => setReference(e.target.value.slice(0, 120))}
                                placeholder="e.g. NIP/TRF/293847"
                                className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-800 rounded-lg bg-white dark:bg-white/[0.03] text-gray-800 dark:text-white/90"
                            />
                        </div>
                    )}

                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                            Note <span className="text-gray-400 font-normal">(optional)</span>
                        </label>
                        <textarea
                            value={note}
                            rows={2}
                            onChange={(e) => setNote(e.target.value.slice(0, 500))}
                            placeholder="e.g. Generator fuel for shop"
                            className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-800 rounded-lg bg-white dark:bg-white/[0.03] text-gray-800 dark:text-white/90"
                        />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={submitting}
                            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
                        >
                            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                            {submitting ? 'Saving...' : 'Save Expense'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
