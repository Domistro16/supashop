'use client';

import { useEffect, useMemo, useState } from 'react';
import { api, Product, PurchaseOrder, Supplier } from '@/lib/api';

const money = (amount: string | number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(Number(amount));

export default function PurchaseOrdersPage() {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [supplierId, setSupplierId] = useState(''); const [productId, setProductId] = useState(''); const [quantity, setQuantity] = useState('1'); const [unitCost, setUnitCost] = useState('');
  const [message, setMessage] = useState(''); const [saving, setSaving] = useState(false);
  const refresh = async () => {
    const [po, supplierResult, productResult] = await Promise.all([api.purchaseOrders.list(), api.suppliers.getAll(), api.products.getAll()]);
    setOrders(po.purchaseOrders); setSuppliers(supplierResult.suppliers); setProducts(productResult);
  };
  useEffect(() => { void refresh().catch((error) => setMessage(error.message || 'Unable to load purchase orders.')); }, []);
  const selectedProduct = useMemo(() => products.find((product) => product.id === productId), [products, productId]);
  const create = async () => {
    if (!supplierId || !productId || Number(quantity) < 1 || Number(unitCost) <= 0) return setMessage('Choose a supplier and product, then enter a positive quantity and supplier cost.');
    setSaving(true); setMessage('');
    try { await api.purchaseOrders.create({ supplierId, items: [{ productId, quantityOrdered: Math.floor(Number(quantity)), unitCost: Number(unitCost) }] }); setSupplierId(''); setProductId(''); setQuantity('1'); setUnitCost(''); await refresh(); }
    catch (error: any) { setMessage(error.message || 'Unable to create purchase order.'); } finally { setSaving(false); }
  };
  const act = async (id: string, action: 'send' | 'receive' | 'cancel') => { setSaving(true); setMessage(''); try { await api.purchaseOrders[action](id); await refresh(); } catch (error: any) { setMessage(error.message || 'Unable to update order.'); } finally { setSaving(false); } };
  return <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8"><div><h1 className="text-2xl font-bold">Purchase orders</h1><p className="text-sm text-gray-500">Order from suppliers, receive stock and protect your cost price.</p></div><section className="rounded-xl border bg-white p-4 shadow-sm dark:bg-gray-900"><h2 className="mb-4 font-semibold">New purchase order</h2><div className="grid gap-3 md:grid-cols-4"><select value={supplierId} onChange={(event) => setSupplierId(event.target.value)} className="rounded-lg border p-2"><option value="">Supplier</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select><select value={productId} onChange={(event) => { setProductId(event.target.value); const product = products.find((item) => item.id === event.target.value); if (product?.costPrice != null) setUnitCost(String(product.costPrice)); }} className="rounded-lg border p-2"><option value="">Product</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select><input value={quantity} onChange={(event) => setQuantity(event.target.value)} type="number" min="1" className="rounded-lg border p-2" placeholder="Pieces ordered"/><input value={unitCost} onChange={(event) => setUnitCost(event.target.value)} type="number" min="1" className="rounded-lg border p-2" placeholder={selectedProduct ? `Cost / piece (retail ${money(selectedProduct.price)})` : 'Cost / piece'}/></div><button disabled={saving} onClick={() => void create()} className="mt-3 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">Create draft</button>{message ? <p className="mt-3 text-sm text-red-600">{message}</p> : null}</section><section className="overflow-hidden rounded-xl border bg-white shadow-sm dark:bg-gray-900"><div className="border-b p-4 font-semibold">Recent orders</div>{orders.length ? <div className="divide-y">{orders.map((order) => <div key={order.id} className="flex flex-wrap items-center gap-3 p-4"><div className="min-w-44 flex-1"><div className="font-medium">{order.poNumber}</div><div className="text-sm text-gray-500">{order.supplier?.name || 'Supplier'} · {order.items?.length || 0} line(s)</div></div><div className="text-sm"><span className="font-medium">{money(order.totalAmount)}</span><span className="ml-2 rounded bg-gray-100 px-2 py-1 text-xs capitalize dark:bg-gray-800">{order.status}</span></div>{order.status === 'draft' ? <><button disabled={saving} onClick={() => void act(order.id, 'send')} className="rounded border px-3 py-1 text-sm">Send</button><button disabled={saving} onClick={() => void act(order.id, 'cancel')} className="rounded border px-3 py-1 text-sm">Cancel</button></> : null}{(order.status === 'sent' || order.status === 'partial') ? <button disabled={saving} onClick={() => void act(order.id, 'receive')} className="rounded bg-emerald-600 px-3 py-1 text-sm text-white">Receive remaining</button> : null}</div>)}</div> : <p className="p-6 text-sm text-gray-500">No purchase orders yet.</p>}</section></main>;
}
