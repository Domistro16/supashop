import { useEffect, useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { FileImage, Minus, Package, Plus, Sparkles, Trash2, UserPlus } from 'lucide-react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { api, Customer, Product, Sale } from '@/lib/api';
import { isNetworkFailure, queueOfflineSale } from '@/lib/offlineSales';
import { useResource } from '@/hooks/useResource';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { AppText, Button, Card, EmptyState, ErrorState, IconButton, Input, LoadingState, PageHeader, Screen, SearchField } from '@/components/ui';
import { radius, space, type } from '@/theme/tokens';
import { getSaleLineTotal, getSaleUnitPrice } from '@/lib/saleUnits';

type PaymentType = 'full' | 'installment';
type PaymentMethod = 'cash' | 'bank_transfer' | 'card';
type UnitMode = 'piece' | 'pack';

type ProofFile = { uri: string; name: string; type: string };
type InstallmentDraft = { amount: number; paymentMethod: PaymentMethod; notes?: string };
type SaleLine = { product: Product; quantity: number; unitMode: UnitMode; discount: number };
export type SaleSubmission = { sale?: Sale; queued: boolean };

const numberValue = (value: string | number | null | undefined) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const productPackSize = (product: Product) => Math.max(1, Number(product.packSize) || 1);
const lineFor = (product: Product): SaleLine => ({ product, quantity: 1, unitMode: 'piece', discount: 0 });
const titleCase = (value: string) => value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

function SaleSheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: React.ReactNode }) {
  const { theme } = useTheme();
  if (!visible) return null;
  return <Modal transparent visible animationType="slide" onRequestClose={onClose}>
    <View style={styles.modalRoot}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close sale form" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]} />
      <View style={[styles.sheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <ScrollView contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView>
      </View>
    </View>
  </Modal>;
}

export function RecordSaleModal({ visible, products, customers, initialProductId, onClose, onSuccess }: { visible: boolean; products: Product[]; customers: Customer[]; initialProductId?: string; onClose: () => void; onSuccess?: (result: SaleSubmission) => void }) {
  return <SaleSheet visible={visible} onClose={onClose}>
    <SaleEntryBody mode="record" products={products} customers={customers} initialProductId={initialProductId} onCancel={onClose} onCompleted={(result) => { onSuccess?.(result); onClose(); }} />
  </SaleSheet>;
}

export function QuickSellModal({ visible, product, customers, onClose, onSuccess }: { visible: boolean; product: Product | null; customers: Customer[]; onClose: () => void; onSuccess?: (result: SaleSubmission) => void }) {
  if (!product) return null;
  return <SaleSheet visible={visible} onClose={onClose}>
    <SaleEntryBody mode="quick" products={[product]} customers={customers} quickProduct={product} onCancel={onClose} onCompleted={(result) => { onSuccess?.(result); onClose(); }} />
  </SaleSheet>;
}

export function SaleComposerScreen() {
  const { currentShop } = useAuth();
  const params = useLocalSearchParams<{ productId?: string | string[] }>();
  const initialProductId = Array.isArray(params.productId) ? params.productId[0] : params.productId;
  const { data, loading, error, refresh } = useResource(async () => {
    const [products, customerResult] = await Promise.all([api.products.getAll(), api.customers.getAll()]);
    return { products, customers: customerResult.customers };
  }, [currentShop?.id]);
  if (loading && !data) return <Screen><LoadingState label="Loading products for sale…" /></Screen>;
  if (error && !data) return <Screen><ErrorState message={error} onRetry={() => void refresh()} /></Screen>;
  return <RecordSaleModal visible products={data?.products || []} customers={data?.customers || []} initialProductId={initialProductId} onClose={() => router.back()} onSuccess={(result) => { if (result.sale) router.replace(`/sales/${result.sale.id}`); else router.back(); }} />;
}

function SaleEntryBody({ mode, products, customers, quickProduct, initialProductId, onCancel, onCompleted }: { mode: 'record' | 'quick'; products: Product[]; customers: Customer[]; quickProduct?: Product; initialProductId?: string; onCancel: () => void; onCompleted: (result: SaleSubmission) => void }) {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const [lines, setLines] = useState<SaleLine[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [saleCustomers, setSaleCustomers] = useState<Customer[]>(customers);
  const [paymentType, setPaymentType] = useState<PaymentType>('full');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [transferNotes, setTransferNotes] = useState('');
  const [transferProof, setTransferProof] = useState<ProofFile | null>(null);
  const [installments, setInstallments] = useState<InstallmentDraft[]>([]);
  const [installmentProofs, setInstallmentProofs] = useState<Array<ProofFile | null>>([]);
  const [newInstallmentAmount, setNewInstallmentAmount] = useState('');
  const [newInstallmentMethod, setNewInstallmentMethod] = useState<PaymentMethod>('cash');
  const [newInstallmentNotes, setNewInstallmentNotes] = useState('');
  const [newInstallmentProof, setNewInstallmentProof] = useState<ProofFile | null>(null);
  const [loyaltySettings, setLoyaltySettings] = useState<{ enabled: boolean; nairaPerPoint: number } | null>(null);
  const [pointsToRedeem, setPointsToRedeem] = useState(0);
  const [cashierInstruction, setCashierInstruction] = useState('');
  const [cashierLoading, setCashierLoading] = useState(false);
  const [cashierNotice, setCashierNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { setSaleCustomers(customers); }, [customers]);
  const selectedCustomer = saleCustomers.find((customer) => customer.id === customerId) || null;
  const canGiveDiscount = mode === 'record' && Boolean(currentShop && (currentShop.role === 'owner' || currentShop.permissions.includes('sales:discount')));

  useEffect(() => {
    if (!quickProduct) return;
    setLines([lineFor(quickProduct)]);
  }, [quickProduct?.id]);

  useEffect(() => {
    if (mode !== 'record' || !initialProductId) return;
    const product = products.find((item) => item.id === initialProductId);
    if (!product || product.stock <= 0) return;
    setLines((current) => current.some((line) => line.product.id === product.id) ? current : [...current, lineFor(product)]);
  }, [initialProductId, mode, products]);

  useEffect(() => {
    let active = true;
    if (mode !== 'quick' || !selectedCustomer) {
      setPointsToRedeem(0);
      return () => { active = false; };
    }
    void api.loyalty.overview().then((overview) => {
      if (active) setLoyaltySettings(overview.settings);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [mode, selectedCustomer?.id]);

  const subtotal = useMemo(() => lines.reduce((sum, line) => sum + getSaleLineTotal({ quantity: line.quantity, unitMode: line.unitMode, packQuantity: line.unitMode === 'pack' ? Math.floor(line.quantity / productPackSize(line.product)) : null, packSize: line.product.packSize, packName: line.product.packName, packPrice: line.product.packPrice, price: line.product.price }) * (1 - line.discount / 100), 0), [lines]);
  const totalCost = useMemo(() => lines.reduce((sum, line) => sum + numberValue(line.product.costPrice) * line.quantity, 0), [lines]);
  const installmentTotal = useMemo(() => installments.reduce((sum, installment) => sum + installment.amount, 0), [installments]);
  const customerPoints = selectedCustomer?.loyaltyPoint?.points || 0;
  const nairaPerPoint = loyaltySettings?.nairaPerPoint || 0;
  const redemptionEnabled = mode === 'quick' && Boolean(loyaltySettings?.enabled && selectedCustomer && customerPoints > 0 && nairaPerPoint > 0);
  const maxRedeemablePoints = redemptionEnabled ? Math.min(customerPoints, Math.floor(subtotal / Math.max(nairaPerPoint, 0.0001))) : 0;
  const redemptionDiscount = redemptionEnabled ? Math.min(subtotal, pointsToRedeem * nairaPerPoint) : 0;
  const total = Math.max(0, subtotal - redemptionDiscount);
  const outstandingBalance = paymentType === 'full' ? 0 : Math.max(0, total - installmentTotal);
  const expectedProfit = Math.max(0, total - totalCost);
  const realizedProfit = total > 0 ? ((paymentType === 'full' ? total : installmentTotal) / total) * expectedProfit : 0;

  useEffect(() => { setPointsToRedeem((current) => Math.min(current, maxRedeemablePoints)); }, [maxRedeemablePoints]);

  const matchingProducts = useMemo(() => {
    const term = productSearch.trim().toLowerCase();
    if (!term) return [];
    return products.filter((product) => product.stock > 0 && !lines.some((line) => line.product.id === product.id) && [product.name, product.categoryName, product.barcode].some((value) => value?.toLowerCase().includes(term))).slice(0, 8);
  }, [lines, productSearch, products]);
  const matchingCustomers = useMemo(() => {
    const term = customerSearch.trim().toLowerCase();
    if (!term) return [];
    return saleCustomers.filter((customer) => [customer.name, customer.phone, customer.email].some((value) => value?.toLowerCase().includes(term))).slice(0, 8);
  }, [customerSearch, saleCustomers]);

  const addProduct = (product: Product) => {
    setLines((current) => current.some((line) => line.product.id === product.id) ? current : [...current, lineFor(product)]);
    setProductSearch('');
  };

  const updateLine = (productId: string, update: Partial<SaleLine>) => {
    setLines((current) => current.map((line) => {
      if (line.product.id !== productId) return line;
      const next = { ...line, ...update };
      const minimum = next.unitMode === 'pack' ? 0 : 1;
      next.quantity = Math.max(minimum, Math.min(next.product.stock, Math.floor(next.quantity)));
      next.discount = Math.max(0, Math.min(100, numberValue(next.discount)));
      return next;
    }));
  };

  const removeLine = (productId: string) => setLines((current) => current.filter((line) => line.product.id !== productId));

  const selectCustomer = (customer: Customer) => {
    setCustomerId(customer.id);
    setCustomerSearch('');
  };

  const createCashierDraft = async () => {
    const instruction = cashierInstruction.trim();
    if (instruction.length < 3) {
      setError('Describe the sale first, for example: “Two Coke and one bread, cash.”');
      return;
    }
    setCashierLoading(true);
    setError(null);
    try {
      const { draft } = await api.ai.cashier(instruction);
      const draftedLines = draft.lines.flatMap((draftLine) => {
        const product = products.find((item) => item.id === draftLine.productId);
        if (!product || product.stock <= 0) return [];
        return [{
          product,
          quantity: Math.max(1, Math.min(product.stock, Math.floor(numberValue(draftLine.quantity)))),
          unitMode: 'piece' as UnitMode,
          discount: canGiveDiscount ? Math.max(0, Math.min(100, numberValue(draftLine.discountPercent))) : 0,
        }];
      });
      if (!draftedLines.length) {
        setError('AI Cashier could not safely match a live product. Refine the sale description or add products manually.');
        return;
      }
      const draftTotal = draftedLines.reduce((sum, line) => sum + numberValue(line.product.price) * line.quantity * (1 - line.discount / 100), 0);
      let remaining = draftTotal;
      const draftedInstallments = draft.installments.flatMap((installment) => {
        const amount = Math.max(0, Math.min(remaining, numberValue(installment.amount)));
        remaining -= amount;
        return amount > 0 ? [{ amount, paymentMethod: installment.paymentMethod, notes: installment.notes }] : [];
      });
      setLines(draftedLines);
      if (draft.customerId && customers.some((customer) => customer.id === draft.customerId)) setCustomerId(draft.customerId);
      setPaymentType(draft.paymentType);
      setPaymentMethod(draft.paymentMethod);
      setTransferNotes(draft.transferNotes || '');
      setInstallments(draftedInstallments);
      setInstallmentProofs(draftedInstallments.map(() => null));
      setCashierNotice([`Draft ready (${Math.round(draft.confidence * 100)}% match).`, ...draft.clarifications].join(' '));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'AI Cashier could not create a sale draft.');
    } finally {
      setCashierLoading(false);
    }
  };

  const pickProof = async (setProof: (proof: ProofFile | null) => void) => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.85 });
      if (result.canceled) return;
      const asset = result.assets[0];
      setProof({ uri: asset.uri, name: asset.fileName || `payment-proof-${Date.now()}.jpg`, type: asset.mimeType || 'image/jpeg' });
    } catch (cause) {
      Alert.alert('SupaShop', cause instanceof Error ? cause.message : 'Unable to choose a proof image.');
    }
  };

  const addInstallment = () => {
    const amount = numberValue(newInstallmentAmount);
    if (amount <= 0) return setError('Enter a valid installment amount.');
    if (amount > outstandingBalance) return setError(`Amount exceeds the remaining balance of ${formatMoney(outstandingBalance)}.`);
    const notes = newInstallmentMethod === 'bank_transfer' ? newInstallmentNotes.trim().slice(0, 500) || undefined : undefined;
    setInstallments((current) => [...current, { amount, paymentMethod: newInstallmentMethod, notes }]);
    setInstallmentProofs((current) => [...current, newInstallmentMethod === 'bank_transfer' ? newInstallmentProof : null]);
    setNewInstallmentAmount('');
    setNewInstallmentMethod('cash');
    setNewInstallmentNotes('');
    setNewInstallmentProof(null);
    setError(null);
  };

  const removeInstallment = (index: number) => {
    setInstallments((current) => current.filter((_, itemIndex) => itemIndex !== index));
    setInstallmentProofs((current) => current.filter((_, itemIndex) => itemIndex !== index));
  };

  const reset = () => {
    setLines(mode === 'quick' && quickProduct ? [lineFor(quickProduct)] : []);
    setProductSearch('');
    setCustomerSearch('');
    setCustomerId('');
    setPaymentType('full');
    setPaymentMethod('cash');
    setTransferNotes('');
    setTransferProof(null);
    setInstallments([]);
    setInstallmentProofs([]);
    setNewInstallmentAmount('');
    setNewInstallmentMethod('cash');
    setNewInstallmentNotes('');
    setNewInstallmentProof(null);
    setPointsToRedeem(0);
    setCashierInstruction('');
    setCashierNotice(null);
    setError(null);
  };

  const uploadProofs = async (sale: Sale) => {
    const savedInstallments = sale.installments?.length ? sale.installments : await api.sales.installments(sale.id);
    const uploads: Array<Promise<unknown>> = [];
    if (paymentType === 'full' && paymentMethod === 'bank_transfer' && transferProof) {
      uploads.push(api.storefront.uploadProof(transferProof, sale.id, savedInstallments[0]?.id));
    }
    if (paymentType === 'installment') {
      installmentProofs.forEach((proof, index) => {
        if (proof && savedInstallments[index]?.id) uploads.push(api.storefront.uploadProof(proof, sale.id, savedInstallments[index].id));
      });
    }
    if (!uploads.length) return 0;
    const results = await Promise.allSettled(uploads);
    return results.filter((result) => result.status === 'rejected').length;
  };

  const submit = async () => {
    if (!lines.length) return setError('Add at least one product before recording this sale.');
    if (lines.some((line) => line.quantity < 1 || line.quantity > line.product.stock)) return setError('Each product quantity must be within the currently available stock.');
    if (paymentType === 'installment' && installments.length === 0) return setError('Add at least one installment payment.');
    setSaving(true);
    setError(null);
    const notes = paymentMethod === 'bank_transfer' ? transferNotes.trim().slice(0, 500) || undefined : undefined;
    const payload = {
      items: lines.map((line) => {
        const packQuantity = line.unitMode === 'pack' ? Math.floor(line.quantity / productPackSize(line.product)) : undefined;
        return { productId: line.product.id, quantity: line.quantity, price: numberValue(line.product.price), discountPercent: mode === 'record' ? line.discount : 0, unitMode: line.unitMode, packQuantity, packSize: line.unitMode === 'pack' ? productPackSize(line.product) : undefined, packName: line.unitMode === 'pack' ? line.product.packName || null : null, packPrice: line.unitMode === 'pack' && line.product.packPrice != null ? numberValue(line.product.packPrice) : null };
      }),
      totalAmount: total,
      customerId: customerId || undefined,
      ...(paymentType === 'full'
        ? { paymentType: 'full' as const, paymentMethod, amountPaid: total, notes, pointsRedeemed: pointsToRedeem || undefined }
        : { paymentType: 'installment' as const, installments, pointsRedeemed: pointsToRedeem || undefined }),
    };
    try {
      const sale = await api.sales.create(payload);
      const failedProofs = await uploadProofs(sale).catch(() => 1);
      if (failedProofs) Alert.alert('Sale recorded', `The sale was saved, but ${failedProofs} proof image${failedProofs === 1 ? '' : 's'} could not be uploaded.`);
      onCompleted({ sale, queued: false });
    } catch (cause) {
      const canQueue = currentShop && isNetworkFailure(cause) && paymentType === 'full' && paymentMethod === 'cash' && !transferProof && pointsToRedeem === 0;
      if (canQueue) {
        await queueOfflineSale(currentShop.id, { items: payload.items, totalAmount: total, customerId: customerId || undefined });
        Alert.alert('Sale saved offline', 'This cash sale is queued and will sync automatically when the app reconnects.');
        onCompleted({ queued: true });
      } else {
        setError(cause instanceof Error ? cause.message : 'Unable to record this sale.');
      }
    } finally {
      setSaving(false);
    }
  };

  return <View style={styles.content}>
    <View style={styles.titleRow}>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}><AppText style={[type.heading, { color: theme.text }]}>{mode === 'quick' ? 'Quick Sell' : 'Record Sale'}</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>{mode === 'quick' ? 'Record this product sale with the same payment options as the web app.' : 'Create a sale by choosing products, quantities, discounts and payment details.'}</AppText></View>
      <Button label="Close" small variant="ghost" disabled={saving} onPress={onCancel} />
    </View>

    {mode === 'quick' && quickProduct ? <Card style={[styles.productInfo, { backgroundColor: theme.brandSoft, borderColor: 'transparent' }]}><View style={{ flex: 1, minWidth: 0, gap: 3 }}><AppText style={[type.bodyMedium, { color: theme.text }]}>{quickProduct.name}</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>{quickProduct.categoryName || 'Uncategorised'} · Available: {quickProduct.stock}</AppText><AppText style={[type.heading, { color: theme.brand }]}>{formatMoney(quickProduct.price)}</AppText></View><Package size={24} color={theme.brand} /></Card> : null}

    {mode === 'record' ? <Card style={{ gap: 10 }}><View style={styles.inlineSpace}><View style={{ flex: 1, minWidth: 0 }}><AppText style={[type.subheading, { color: theme.text }]}>AI Cashier</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>Describe the sale and review the live-data draft before recording it.</AppText></View><Sparkles size={20} color={theme.brand} /></View><Input label="What was sold?" value={cashierInstruction} onChangeText={setCashierInstruction} placeholder="e.g. Two Coke, one bread for Ada, paid cash" multiline style={styles.notesInput} /><Button label="Create review draft" small variant="secondary" loading={cashierLoading} disabled={cashierLoading} icon={<Sparkles size={15} color={theme.text} />} onPress={() => void createCashierDraft()} />{cashierNotice ? <AppText style={[type.caption, { color: theme.warning }]}>{cashierNotice}</AppText> : null}</Card> : null}

    <CustomerChooser customers={saleCustomers} selectedCustomer={selectedCustomer} search={customerSearch} matches={matchingCustomers} onSearch={setCustomerSearch} onSelect={selectCustomer} onCreated={(customer) => { setSaleCustomers((current) => [customer, ...current]); selectCustomer(customer); }} onClear={() => { setCustomerId(''); setCustomerSearch(''); }} />

    {mode === 'record' ? <Card style={{ gap: 10 }}><AppText style={[type.subheading, { color: theme.text }]}>Add products</AppText><SearchField value={productSearch} onChangeText={setProductSearch} placeholder="Search products by name, category or barcode" />{matchingProducts.map((product) => <Pressable key={product.id} onPress={() => addProduct(product)} style={[styles.resultRow, { borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}><View style={{ flex: 1, minWidth: 0 }}><AppText style={[type.bodyMedium, { color: theme.text }]} numberOfLines={1}>{product.name}</AppText><AppText style={[type.caption, { color: theme.textMuted }]} numberOfLines={1}>{product.categoryName || 'Uncategorised'} · {product.stock} available</AppText></View><AppText style={[type.bodyMedium, { color: theme.brand }]}>{formatMoney(product.price)}</AppText></Pressable>)}</Card> : null}

    <View style={{ gap: 10 }}>{lines.length === 0 ? <EmptyState title="No products selected" description="Search the live inventory above to add products to this sale." /> : lines.map((line) => <SaleLineCard key={line.product.id} line={line} quick={mode === 'quick'} canGiveDiscount={canGiveDiscount} onUpdate={(update) => updateLine(line.product.id, update)} onRemove={() => removeLine(line.product.id)} />)}</View>

    {redemptionEnabled ? <Card style={[styles.loyalty, { backgroundColor: theme.warningSoft, borderColor: theme.warning }]}><View style={styles.inlineSpace}><View><AppText style={[type.bodyMedium, { color: theme.warning }]}>Redeem loyalty points</AppText><AppText style={[type.caption, { color: theme.warning }]}>{customerPoints.toLocaleString()} pts available</AppText></View><Button label={`Max (${maxRedeemablePoints})`} small variant="ghost" onPress={() => setPointsToRedeem(maxRedeemablePoints)} /></View><Input label="Points to redeem" value={pointsToRedeem ? String(pointsToRedeem) : ''} onChangeText={(value) => setPointsToRedeem(Math.max(0, Math.min(maxRedeemablePoints, numberValue(value))))} keyboardType="number-pad" placeholder="0" />{pointsToRedeem > 0 ? <AppText style={[type.caption, { color: theme.warning }]}>Discount: {formatMoney(redemptionDiscount)}</AppText> : null}</Card> : null}

    <Card style={{ gap: 13 }}><AppText style={[type.subheading, { color: theme.text }]}>Payment</AppText><SegmentedChoice value={paymentType} options={[{ value: 'full', label: 'Full Payment' }, { value: 'installment', label: 'Installment' }]} onChange={(value) => { setPaymentType(value as PaymentType); if (value === 'full') { setInstallments([]); setInstallmentProofs([]); } }} />
      {paymentType === 'full' ? <><AppText style={[type.bodyMedium, { color: theme.text }]}>Payment method</AppText><SegmentedChoice value={paymentMethod} options={[{ value: 'cash', label: 'Cash' }, { value: 'bank_transfer', label: 'Bank transfer' }, { value: 'card', label: 'Card' }]} onChange={(value) => setPaymentMethod(value as PaymentMethod)} />{paymentMethod === 'bank_transfer' ? <View style={[styles.bankBox, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}><Input label="Notes (optional)" value={transferNotes} onChangeText={(value) => setTransferNotes(value.slice(0, 500))} placeholder="e.g. Sent from GTBank — John A." multiline style={styles.notesInput} /><ProofPicker proof={transferProof} label="Attach receipt image (optional)" onPick={() => void pickProof(setTransferProof)} onClear={() => setTransferProof(null)} /></View> : null}</> : <InstallmentEditor installments={installments} proofs={installmentProofs} amount={newInstallmentAmount} method={newInstallmentMethod} notes={newInstallmentNotes} proof={newInstallmentProof} outstandingBalance={outstandingBalance} onAmount={setNewInstallmentAmount} onMethod={setNewInstallmentMethod} onNotes={(value) => setNewInstallmentNotes(value.slice(0, 500))} onProof={() => void pickProof(setNewInstallmentProof)} onClearProof={() => setNewInstallmentProof(null)} onAdd={addInstallment} onRemove={removeInstallment} />}</Card>

    <Card style={[styles.summary, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}>{redemptionDiscount > 0 ? <><SummaryRow label="Subtotal" value={formatMoney(subtotal)} /><SummaryRow label={`Points redeemed (${pointsToRedeem.toLocaleString()})`} value={`- ${formatMoney(redemptionDiscount)}`} tone="warning" /></> : null}<View style={[styles.totalRow, { borderTopColor: theme.border }]}><View style={{ flex: 1 }}><AppText style={[type.subheading, { color: theme.text }]}>Total Price</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>Expected profit: {formatMoney(expectedProfit)} · {total ? `${Math.round((expectedProfit / total) * 100)}%` : '0%'}</AppText><AppText style={[type.caption, { color: theme.success }]}>Realized profit: {formatMoney(realizedProfit)}</AppText></View><AppText style={[type.title, { color: theme.brand }]}>{formatMoney(total)}</AppText></View>{paymentType === 'installment' ? <><SummaryRow label={`Paid (${installments.length} installment${installments.length === 1 ? '' : 's'})`} value={formatMoney(installmentTotal)} tone="success" /><SummaryRow label="Remaining" value={formatMoney(outstandingBalance)} tone={outstandingBalance > 0 ? 'warning' : 'success'} />{outstandingBalance > 0 ? <View style={[styles.pendingWarning, { backgroundColor: theme.warningSoft }]}><AppText style={[type.caption, { color: theme.warning }]}>This sale will be marked as Pending until fully paid.</AppText></View> : null}</> : null}</Card>

    {error ? <AppText style={[type.caption, { color: theme.danger }]}>{error}</AppText> : null}
    <View style={styles.actions}><Button label="Reset" small variant="outline" disabled={saving} onPress={reset} style={{ flex: 1 }} /><Button label={saving ? 'Recording…' : 'Record Sale'} small loading={saving} disabled={!lines.length || (paymentType === 'installment' && installments.length === 0)} onPress={() => void submit()} style={{ flex: 1 }} /></View>
  </View>;
}

function CustomerChooser({ customers, selectedCustomer, search, matches, onSearch, onSelect, onCreated, onClear }: { customers: Customer[]; selectedCustomer: Customer | null; search: string; matches: Customer[]; onSearch: (value: string) => void; onSelect: (customer: Customer) => void; onCreated: (customer: Customer) => void; onClear: () => void }) {
  const { theme } = useTheme();
  const [open, setOpen] = useState(false); const [form, setForm] = useState({ name: '', phone: '', email: '' }); const [saving, setSaving] = useState(false); const [error, setError] = useState<string | null>(null);
  const create = async () => { if (!form.name.trim()) return setError('Customer name is required.'); setSaving(true); setError(null); try { const result = await api.customers.create({ name: form.name.trim(), phone: form.phone.trim() || undefined, email: form.email.trim() || undefined }); onCreated(result.customer); setForm({ name: '', phone: '', email: '' }); setOpen(false); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to create customer.'); } finally { setSaving(false); } };
  return <Card style={{ gap: 9 }}><View style={styles.inlineSpace}><View><AppText style={[type.subheading, { color: theme.text }]}>Customer (optional)</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>Choose or create a customer for this sale.</AppText></View><View style={{ flexDirection: 'row', gap: 6 }}>{selectedCustomer ? <Button label="Clear" small variant="ghost" onPress={onClear} /> : null}<Button label="New" small variant="secondary" icon={<UserPlus size={14} color={theme.brand} />} onPress={() => { setError(null); setOpen(true); }} /></View></View>{selectedCustomer ? <View style={[styles.selectedCustomer, { backgroundColor: theme.successSoft }]}><View style={{ flex: 1, minWidth: 0 }}><AppText style={[type.bodyMedium, { color: theme.text }]}>{selectedCustomer.name}</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>{selectedCustomer.phone || selectedCustomer.email || 'No phone or email'}</AppText></View><AppText style={[type.caption, { color: theme.success }]}>{selectedCustomer.loyaltyPoint?.points || 0} pts</AppText></View> : <><SearchField value={search} onChangeText={onSearch} placeholder={customers.length ? 'Search customers by name, phone or email' : 'No customers yet — create one'} editable={customers.length > 0} />{matches.map((customer) => <Pressable key={customer.id} onPress={() => onSelect(customer)} style={[styles.resultRow, { borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}><View style={{ flex: 1, minWidth: 0 }}><AppText style={[type.bodyMedium, { color: theme.text }]}>{customer.name}</AppText><AppText style={[type.caption, { color: theme.textMuted }]} numberOfLines={1}>{customer.phone || customer.email || 'No contact details'}</AppText></View><AppText style={[type.caption, { color: theme.textSubtle }]}>{customer.loyaltyPoint?.points || 0} pts</AppText></Pressable>)}</>}<Modal transparent visible={open} animationType="slide" onRequestClose={() => setOpen(false)}><Pressable onPress={() => setOpen(false)} style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]} /><View style={[styles.customerSheet, { backgroundColor: theme.surface }]}><AppText style={[type.heading, { color: theme.text }]}>Create customer</AppText><Input label="Name" value={form.name} onChangeText={(name) => setForm((current) => ({ ...current, name }))} placeholder="Customer name" autoFocus /><Input label="Phone (optional)" value={form.phone} onChangeText={(phone) => setForm((current) => ({ ...current, phone }))} keyboardType="phone-pad" placeholder="080…" /><Input label="Email (optional)" value={form.email} onChangeText={(email) => setForm((current) => ({ ...current, email }))} autoCapitalize="none" keyboardType="email-address" />{error ? <AppText style={[type.caption, { color: theme.danger }]}>{error}</AppText> : null}<View style={styles.actions}><Button label="Cancel" small variant="outline" onPress={() => setOpen(false)} style={{ flex: 1 }} /><Button label="Create & select" small loading={saving} onPress={() => void create()} style={{ flex: 1 }} /></View></View></Modal></Card>;
}

function SaleLineCard({ line, quick, canGiveDiscount, onUpdate, onRemove }: { line: SaleLine; quick: boolean; canGiveDiscount: boolean; onUpdate: (update: Partial<SaleLine>) => void; onRemove: () => void }) {
  const { theme } = useTheme();
  const packSize = productPackSize(line.product);
  const hasPack = packSize > 1;
  const unitQuantity = line.unitMode === 'pack' ? Math.floor(line.quantity / packSize) : line.quantity;
  const extras = line.unitMode === 'pack' ? line.quantity % packSize : 0;
  const maxUnits = line.unitMode === 'pack' ? Math.floor(line.product.stock / packSize) : line.product.stock;
  const minimum = line.unitMode === 'pack' ? 0 : 1;
  const setUnitQuantity = (value: number) => {
    const safe = Math.max(minimum, Math.min(maxUnits, Math.floor(value)));
    onUpdate({ quantity: line.unitMode === 'pack' ? safe * packSize + extras : safe });
  };
  const setMode = (mode: UnitMode) => {
    if (mode === line.unitMode) return;
    if (mode === 'pack') onUpdate({ unitMode: mode, quantity: Math.max(packSize, Math.min(line.product.stock, line.quantity)) });
    else onUpdate({ unitMode: mode, quantity: Math.max(1, line.quantity) });
  };
  const saleUnit = { quantity: line.quantity, unitMode: line.unitMode, packQuantity: line.unitMode === 'pack' ? unitQuantity : null, packSize, packName: line.product.packName, packPrice: line.product.packPrice, price: line.product.price };
  const lineTotal = getSaleLineTotal(saleUnit) * (1 - line.discount / 100);
  return <Card style={{ gap: 11 }}><View style={styles.lineHead}><View style={{ flex: 1, minWidth: 0 }}><AppText style={[type.subheading, { color: theme.text }]} numberOfLines={1}>{line.product.name}</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>{line.product.categoryName || 'Uncategorised'} · {line.product.stock} available</AppText><AppText style={[type.bodyMedium, { color: theme.brand }]}>{formatMoney(getSaleUnitPrice(saleUnit))} / {line.unitMode === 'pack' ? (line.product.packName || 'pack') : 'pc'}</AppText></View>{!quick ? <IconButton label={`Remove ${line.product.name}`} onPress={onRemove} icon={<Trash2 size={17} color={theme.danger} />} /> : null}</View>{hasPack ? <><AppText style={[type.bodyMedium, { color: theme.text }]}>Sell as</AppText><SegmentedChoice value={line.unitMode} options={[{ value: 'piece', label: 'Piece' }, { value: 'pack', label: line.product.packName ? `${line.product.packName} of ${packSize}` : `Pack of ${packSize}` }]} onChange={(value) => setMode(value as UnitMode)} /></> : null}<View style={styles.quantityEdit}><IconButton label={`Subtract one ${line.product.name}`} onPress={() => setUnitQuantity(unitQuantity - 1)} icon={<Minus size={17} color={theme.text} />} style={{ opacity: unitQuantity <= minimum ? 0.45 : 1 }} /><Input containerStyle={{ flex: 1 }} label={line.unitMode === 'pack' ? `${line.product.packName || 'Pack'} quantity` : 'Quantity'} value={String(unitQuantity)} onChangeText={(value) => setUnitQuantity(numberValue(value))} keyboardType="number-pad" /><IconButton label={`Add one ${line.product.name}`} onPress={() => setUnitQuantity(unitQuantity + 1)} icon={<Plus size={17} color={theme.text} />} style={{ opacity: unitQuantity >= maxUnits ? 0.45 : 1 }} /></View>{line.unitMode === 'pack' ? <><Input label="Loose pieces (optional)" value={String(extras)} onChangeText={(value) => { const loose = Math.max(0, Math.min(packSize - 1, Math.floor(numberValue(value)))); const pieces = unitQuantity * packSize + loose; onUpdate({ quantity: Math.min(line.product.stock, pieces) }); }} keyboardType="number-pad" /><AppText style={[type.caption, { color: theme.textMuted }]}>{unitQuantity} × {packSize}{extras ? ` + ${extras}` : ''} = {line.quantity} pieces</AppText></> : null}{!quick && canGiveDiscount ? <Input label="Discount %" value={String(line.discount)} onChangeText={(value) => onUpdate({ discount: Math.max(0, Math.min(100, numberValue(value))) })} keyboardType="decimal-pad" /> : null}{!quick && !canGiveDiscount ? <AppText style={[type.caption, { color: theme.textSubtle }]}>Discounts are available to owners and staff with the sales:discount permission.</AppText> : null}<View style={[styles.lineTotal, { borderTopColor: theme.divider }]}><AppText style={[type.bodyMedium, { color: theme.textMuted }]}>Line total</AppText><AppText style={[type.subheading, { color: theme.text }]}>{formatMoney(lineTotal)}</AppText></View></Card>;
}

function SegmentedChoice({ value, options, onChange }: { value: string; options: Array<{ value: string; label: string }>; onChange: (value: string) => void }) {
  const { theme } = useTheme();
  return <View style={[styles.segmented, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}>{options.map((option) => <Pressable key={option.value} accessibilityRole="button" onPress={() => onChange(option.value)} style={[styles.segment, option.value === value && { backgroundColor: theme.brand }]}><AppText style={[type.label, { color: option.value === value ? '#fff' : theme.text, textAlign: 'center' }]} numberOfLines={1}>{option.label}</AppText></Pressable>)}</View>;
}

function ProofPicker({ proof, label, onPick, onClear }: { proof: ProofFile | null; label: string; onPick: () => void; onClear: () => void }) {
  const { theme } = useTheme();
  return <View style={{ gap: 6 }}><Button label={proof ? 'Change proof image' : label} small variant="outline" icon={<FileImage size={16} color={theme.text} />} onPress={onPick} />{proof ? <View style={styles.proofRow}><AppText style={[type.caption, { color: theme.success, flex: 1 }]} numberOfLines={1}>{proof.name}</AppText><Button label="Remove" small variant="ghost" onPress={onClear} /></View> : null}</View>;
}

function InstallmentEditor({ installments, proofs, amount, method, notes, proof, outstandingBalance, onAmount, onMethod, onNotes, onProof, onClearProof, onAdd, onRemove }: { installments: InstallmentDraft[]; proofs: Array<ProofFile | null>; amount: string; method: PaymentMethod; notes: string; proof: ProofFile | null; outstandingBalance: number; onAmount: (value: string) => void; onMethod: (value: PaymentMethod) => void; onNotes: (value: string) => void; onProof: () => void; onClearProof: () => void; onAdd: () => void; onRemove: (index: number) => void }) {
  const { theme } = useTheme();
  return <View style={{ gap: 12 }}>{installments.length ? <View style={[styles.installmentList, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}><AppText style={[type.label, { color: theme.textSubtle }]}>INSTALLMENTS ADDED</AppText>{installments.map((installment, index) => <View key={`${installment.amount}-${index}`} style={[styles.installmentRow, index !== installments.length - 1 && { borderBottomColor: theme.divider, borderBottomWidth: StyleSheet.hairlineWidth }]}><View style={{ flex: 1, minWidth: 0 }}><AppText style={[type.bodyMedium, { color: theme.text }]}>{formatMoney(installment.amount)} · {titleCase(installment.paymentMethod)}</AppText>{installment.notes ? <AppText style={[type.caption, { color: theme.textMuted }]} numberOfLines={1}>{installment.notes}</AppText> : null}{proofs[index] ? <AppText style={[type.caption, { color: theme.brand }]}>Proof image attached</AppText> : null}</View><Button label="Remove" small variant="ghost" onPress={() => onRemove(index)} /></View>)}</View> : null}{outstandingBalance > 0 ? <View style={[styles.addInstallment, { borderColor: theme.border }]}><AppText style={[type.bodyMedium, { color: theme.text }]}>Add installment</AppText><Input label={`Amount (up to ${formatMoney(outstandingBalance)})`} value={amount} onChangeText={onAmount} keyboardType="decimal-pad" placeholder="0" /><SegmentedChoice value={method} options={[{ value: 'cash', label: 'Cash' }, { value: 'bank_transfer', label: 'Bank transfer' }, { value: 'card', label: 'Card' }]} onChange={(value) => onMethod(value as PaymentMethod)} />{method === 'bank_transfer' ? <View style={[styles.bankBox, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}><Input label="Notes (optional)" value={notes} onChangeText={onNotes} placeholder="e.g. GTBank transfer" multiline style={styles.notesInput} /><ProofPicker proof={proof} label="Attach proof (optional)" onPick={onProof} onClear={onClearProof} /></View> : null}<Button label="Add installment" small variant="outline" icon={<Plus size={15} color={theme.text} />} onPress={onAdd} /></View> : null}</View>;
}

function SummaryRow({ label, value, tone }: { label: string; value: string; tone?: 'success' | 'warning' }) {
  const { theme } = useTheme();
  const color = tone === 'success' ? theme.success : tone === 'warning' ? theme.warning : theme.text;
  return <View style={styles.summaryRow}><AppText style={[type.body, { color: theme.textMuted }]}>{label}</AppText><AppText style={[type.bodyMedium, { color }]}>{value}</AppText></View>;
}

function formatMoney(value: string | number) {
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(numberValue(value));
}

const styles = StyleSheet.create({
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '94%', borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, borderTopWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  sheetContent: { padding: space.md, paddingBottom: space.xxxl, gap: space.md },
  content: { gap: space.md },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  productInfo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  inlineSpace: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  resultRow: { minHeight: 56, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 10 },
  selectedCustomer: { minHeight: 54, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 9 },
  customerSheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, padding: space.lg, paddingBottom: space.xxxl, gap: 12 },
  loyalty: { gap: 10 },
  segmented: { minHeight: 42, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: 3, flexDirection: 'row', gap: 3 },
  segment: { flex: 1, minWidth: 0, minHeight: 34, borderRadius: 7, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  bankBox: { gap: 10, padding: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md },
  notesInput: { minHeight: 72, textAlignVertical: 'top' },
  proofRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  quantityEdit: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  lineHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  lineTotal: { paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  installmentList: { gap: 4, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: 10 },
  installmentRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7 },
  addInstallment: { borderWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed', borderRadius: radius.md, padding: 11, gap: 10 },
  summary: { gap: 10 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  totalRow: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  pendingWarning: { borderRadius: radius.md, padding: 10 },
  actions: { flexDirection: 'row', gap: 10 },
});
