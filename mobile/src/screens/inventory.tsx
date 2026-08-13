import { useEffect, useMemo, useState } from 'react';
import { Alert, Image, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Barcode, Camera, ChevronDown, CircleDollarSign, Download, FileImage, FileText, LayoutGrid, List, MessageCircle, Minus, Package, Plus, Printer, QrCode, RefreshCw, ScanLine, Share2, ShoppingBag, Trash2 } from 'lucide-react-native';
import { api, Customer, formatCurrency, formatDate, Product, Sale, Supplier } from '@/lib/api';
import { isNetworkFailure, queueOfflineSale } from '@/lib/offlineSales';
import { useResource } from '@/hooks/useResource';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { AppText, Button, Card, EmptyState, ErrorState, IconButton, Input, ListRow, LoadingState, MetricCard, OptionSheet, PageHeader, Screen, SearchField, SectionHeading, StatusBadge, confirm } from '@/components/ui';
import { QuickSellModal, RecordSaleModal, SaleComposerScreen as FullSaleComposerScreen } from '@/components/sales/SaleEntry';
import { inventoryPdfHtml, printPdf, receiptPdfHtml, sharePdf } from '@/lib/pdf';
import { radius, space, type } from '@/theme/tokens';
import { formatSaleQuantity, getSaleLineTotal, getSaleUnitPrice } from '@/lib/saleUnits';

const asNumber = (value: string | number | null | undefined) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

type ProductForm = {
  name: string;
  stock: string;
  price: string;
  costPrice: string;
  categoryName: string;
  supplierId: string;
  barcode: string;
  packSize: string;
  packName: string;
  packPrice: string;
};

const emptyProduct: ProductForm = { name: '', stock: '', price: '', costPrice: '', categoryName: '', supplierId: '', barcode: '', packSize: '1', packName: '', packPrice: '' };

const productAccents = ['#465fff', '#16a34a', '#9333ea', '#ea580c', '#db2777', '#0891b2'];
const accentFor = (value: string) => productAccents[Math.abs([...value].reduce((total, character) => total + character.charCodeAt(0), 0)) % productAccents.length];

export function ProductsScreen() {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const { width: viewportWidth } = useWindowDimensions();
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [saleOpen, setSaleOpen] = useState(false);
  const [quickSellProduct, setQuickSellProduct] = useState<Product | null>(null);
  const { data, loading, refreshing, error, refresh } = useResource(async () => {
    const [products, categories, customerResult] = await Promise.all([api.products.getAll(), api.products.categories(), api.customers.getAll()]);
    return { products, categories, customers: customerResult.customers };
  }, [currentShop?.id]);
  const productCardWidth = Math.floor(Math.max(0, viewportWidth - (space.md * 2) - 10) / 2);
  const products = useMemo(() => (data?.products || []).filter((product) => [product.name, product.categoryName, product.barcode].some((value) => value?.toLowerCase().includes(search.toLowerCase()))), [data?.products, search]);
  const scanToSell = (code: string) => {
    const product = (data?.products || []).find((item) => item.barcode === code);
    setScannerOpen(false);
    if (!product) return Alert.alert('Product not found', `No live product uses barcode ${code}.`);
    if (product.stock <= 0) return Alert.alert('Out of stock', `${product.name} cannot be sold because it has no available stock.`);
    setQuickSellProduct(product);
  };
  const exportInventory = async () => {
    try {
      await sharePdf({
        title: `${currentShop?.name || 'SupaShop'} product inventory`,
        html: inventoryPdfHtml({ shopName: currentShop?.name || 'Supashop', shopAddress: currentShop?.address, products: data?.products || [] }),
      });
    } catch (cause) {
      Alert.alert('Unable to export inventory PDF', cause instanceof Error ? cause.message : 'Try again.');
    }
  };
  const printInventory = async () => {
    try {
      await printPdf({ html: inventoryPdfHtml({ shopName: currentShop?.name || 'Supashop', shopAddress: currentShop?.address, products: data?.products || [] }) });
    } catch (cause) {
      Alert.alert('Unable to print inventory', cause instanceof Error ? cause.message : 'Try again.');
    }
  };
  if (loading && !data) return <Screen><LoadingState label="Loading live inventory…" /></Screen>;
  if (error && !data) return <Screen><ErrorState message={error} onRetry={() => void refresh()} /></Screen>;
  return <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={theme.brand} />}>
    <PageHeader title="Products" description={`${data?.products.length || 0} products in the active shop`} action={<Button label="Add" small icon={<Plus size={16} color="#fff" />} onPress={() => router.push('/products/add')} />} />
    <View style={styles.productActions}>
      <View style={[styles.viewToggle, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}><IconButton label="Grid view" onPress={() => setViewMode('grid')} icon={<LayoutGrid size={17} color={viewMode === 'grid' ? theme.brand : theme.textSubtle} />} style={[styles.toggleButton, viewMode === 'grid' && { backgroundColor: theme.brandSoft, borderColor: theme.brand }]} /><IconButton label="List view" onPress={() => setViewMode('list')} icon={<List size={17} color={viewMode === 'list' ? theme.brand : theme.textSubtle} />} style={[styles.toggleButton, viewMode === 'list' && { backgroundColor: theme.brandSoft, borderColor: theme.brand }]} /></View>
      <Button label="Refresh" small variant="outline" icon={<RefreshCw size={15} color={theme.text} />} onPress={() => void refresh()} />
      <Button label="Export" small variant="outline" icon={<FileText size={15} color={theme.text} />} onPress={() => void exportInventory()} />
      <Button label="Print" small variant="outline" icon={<Printer size={15} color={theme.text} />} onPress={() => void printInventory()} />
      <Button label="Scan sell" small variant="secondary" icon={<ScanLine size={15} color={theme.brand} />} onPress={() => setScannerOpen(true)} />
      <Button label="New sale" small onPress={() => setSaleOpen(true)} />
    </View>
    <SearchField value={search} onChangeText={setSearch} placeholder="Search by product, category or barcode" style={styles.search} />
    <View style={styles.summary}><Card style={{ flex: 1, gap: 4 }}><AppText style={[type.heading, { color: theme.text }]}>{String(data?.products.length || 0)}</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>All products</AppText></Card><Card style={{ flex: 1, gap: 4 }}><AppText style={[type.heading, { color: theme.warning }]}>{String((data?.products || []).filter((item) => item.stock <= 5).length)}</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>Low stock</AppText></Card><Card style={{ flex: 1, gap: 4 }}><AppText style={[type.heading, { color: theme.brand }]}>{String(data?.categories.length || 0)}</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>Categories</AppText></Card></View>
    {products.length === 0 ? <EmptyState title={search ? 'No products match' : 'No products yet'} description={search ? 'Try a different product name, category or barcode.' : 'Add your first live inventory item to start selling.'} action={!search ? <Button label="Add product" small onPress={() => router.push('/products/add')} /> : undefined} /> : viewMode === 'grid' ? <View style={styles.productGrid}>{products.map((product) => <ProductCard key={product.id} product={product} width={productCardWidth} onQuickSell={() => setQuickSellProduct(product)} />)}</View> : <Card style={{ paddingVertical: 2 }}>{products.map((product, index) => <ProductListRow key={product.id} product={product} last={index === products.length - 1} onQuickSell={() => setQuickSellProduct(product)} />)}</Card>}
    <BarcodeScanner visible={scannerOpen} onClose={() => setScannerOpen(false)} onScan={scanToSell} />
    <RecordSaleModal visible={saleOpen} products={data?.products || []} customers={data?.customers || []} onClose={() => setSaleOpen(false)} onSuccess={(result) => { void refresh(); if (result.sale) router.push(`/sales/${result.sale.id}`); }} />
    <QuickSellModal visible={Boolean(quickSellProduct)} product={quickSellProduct} customers={data?.customers || []} onClose={() => setQuickSellProduct(null)} onSuccess={(result) => { void refresh(); if (result.sale) router.push(`/sales/${result.sale.id}`); }} />
  </Screen>;
}

function ProductCard({ product, width, onQuickSell }: { product: Product; width: number; onQuickSell: () => void }) {
  const { theme } = useTheme();
  const stock = product.stock <= 0 ? { label: 'Out of stock', color: theme.danger, soft: theme.dangerSoft } : product.stock <= 10 ? { label: `${product.stock} left`, color: theme.warning, soft: theme.warningSoft } : { label: `${product.stock} in stock`, color: theme.success, soft: theme.successSoft };
  return <View style={{ width }}><Card onPress={() => router.push(`/products/${product.id}`)} accessibilityLabel={`Open ${product.name}`} style={styles.productCard}><View style={[styles.productHero, { backgroundColor: accentFor(product.categoryName || product.name) }]}><AppText style={[type.title, { color: '#fff' }]}>{product.name.split(/\s+/).slice(0, 2).map((part) => part.slice(0, 1)).join('').toUpperCase()}</AppText><Package size={20} color="rgba(255,255,255,0.76)" /><View style={styles.categoryBadge}><AppText style={[type.label, { color: theme.text }]} numberOfLines={1}>{product.categoryName || 'Uncategorised'}</AppText></View></View><View style={{ gap: 6, padding: 12 }}><AppText style={[type.bodyMedium, { color: theme.text }]} numberOfLines={2}>{product.name}</AppText><AppText style={[type.heading, { color: theme.text }]} numberOfLines={1}>{formatCurrency(product.price)}</AppText><View style={[styles.stockBadge, { backgroundColor: stock.soft }]}><AppText style={[type.label, { color: stock.color }]}>{stock.label}</AppText></View>{product.packName ? <AppText style={[type.caption, { color: theme.textMuted }]}>{product.packSize || 1} {product.packName}</AppText> : null}<Button label="Quick sell" small variant="outline" disabled={product.stock <= 0} icon={<ShoppingBag size={14} color={theme.brand} />} onPress={onQuickSell} /></View></Card></View>;
}

function ProductListRow({ product, last, onQuickSell }: { product: Product; last: boolean; onQuickSell: () => void }) {
  const { theme } = useTheme();
  const stockColor = product.stock <= 0 ? theme.danger : product.stock <= 10 ? theme.warning : theme.success;
  return <View style={[styles.productListRow, !last && { borderBottomColor: theme.divider, borderBottomWidth: StyleSheet.hairlineWidth }]}><Pressable onPress={() => router.push(`/products/${product.id}`)} style={{ flex: 1, minWidth: 0, gap: 3 }}><AppText style={[type.bodyMedium, { color: theme.text }]} numberOfLines={1}>{product.name}</AppText><AppText style={[type.caption, { color: theme.textMuted }]} numberOfLines={1}>{product.categoryName || 'Uncategorised'}{product.barcode ? ` · ${product.barcode}` : ''}</AppText><AppText style={[type.caption, { color: stockColor }]}>{formatCurrency(product.price)} · {product.stock} in stock</AppText></Pressable><View style={{ gap: 6, alignItems: 'flex-end' }}><Button label="Sell" small variant="secondary" disabled={product.stock <= 0} onPress={onQuickSell} /><IconButton label={`Edit ${product.name}`} onPress={() => router.push(`/products/${product.id}`)} icon={<ChevronDown size={16} color={theme.textSubtle} style={{ transform: [{ rotate: '-90deg' }] }} />} style={styles.rowEditButton} /></View></View>;
}

export function ProductEditorScreen({ productId }: { productId?: string }) {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const [form, setForm] = useState<ProductForm>(emptyProduct);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supplierOpen, setSupplierOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const { data, loading } = useResource(async () => {
    const [suppliersResult, categoriesResult, productResult] = await Promise.allSettled([
      api.suppliers.getAll(),
      api.products.categories(),
      productId ? api.products.getById(productId) : Promise.resolve(null),
    ]);
    return {
      suppliers: suppliersResult.status === 'fulfilled' ? suppliersResult.value.suppliers : [] as Supplier[],
      categories: categoriesResult.status === 'fulfilled' ? categoriesResult.value : [] as string[],
      product: productResult.status === 'fulfilled' ? productResult.value : null,
    };
  }, [currentShop?.id, productId]);
  useEffect(() => {
    const product = data?.product;
    if (!product) return;
    setForm({ name: product.name, stock: String(product.stock), price: String(product.price), costPrice: product.costPrice == null ? '' : String(product.costPrice), categoryName: product.categoryName || '', supplierId: product.supplierId || '', barcode: product.barcode || '', packSize: String(product.packSize || 1), packName: product.packName || '', packPrice: product.packPrice == null ? '' : String(product.packPrice) });
  }, [data?.product]);
  const update = (key: keyof ProductForm) => (value: string) => setForm((current) => ({ ...current, [key]: value }));
  const selectedSupplier = data?.suppliers.find((supplier) => supplier.id === form.supplierId);

  const save = async () => {
    if (!form.name.trim() || form.stock === '' || form.price === '') return setError('Product name, stock and selling price are required.');
    if (!Number.isInteger(asNumber(form.stock)) || asNumber(form.stock) < 0 || asNumber(form.price) <= 0) return setError('Stock must be a whole number and retail price must be greater than zero.');
    const packSize = Math.max(1, Math.floor(asNumber(form.packSize) || 1));
    if (form.packPrice && (packSize <= 1 || asNumber(form.packPrice) <= 0)) return setError('Set a pack size above one and a positive wholesale pack price.');
    setSaving(true);
    setError(null);
    const payload = {
      name: form.name.trim(), stock: Math.floor(asNumber(form.stock)), price: asNumber(form.price), costPrice: form.costPrice ? asNumber(form.costPrice) : undefined,
      categoryName: form.categoryName.trim() || undefined, supplierId: form.supplierId || undefined, barcode: form.barcode.trim() || null,
      packSize, packName: form.packName.trim() || null, packPrice: form.packPrice ? asNumber(form.packPrice) : null,
    };
    try {
      if (productId) await api.products.update(productId, payload);
      else await api.products.create(payload as never);
      router.replace('/products');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save this product.');
    } finally {
      setSaving(false);
    }
  };
  const remove = () => confirm('Delete product?', `${form.name || 'This product'} will be removed from inventory.`, () => { if (productId) void api.products.remove(productId).then(() => router.replace('/products')).catch((cause) => setError(cause instanceof Error ? cause.message : 'Unable to remove product.')); }, true);

  if (loading && productId && !data?.product) return <Screen><LoadingState label="Opening product…" /></Screen>;
  return <Screen><PageHeader title={productId ? 'Edit product' : 'Add product'} description={productId ? 'Update live inventory details.' : 'This product is created in the active shop.'} back onBack={() => router.back()} action={productId ? <IconButton label="Delete product" onPress={remove} icon={<Trash2 size={18} color={theme.danger} />} /> : undefined} />
    <Card style={{ gap: 15 }}>
      <Input label="Product name" value={form.name} onChangeText={update('name')} placeholder="e.g. Premium rice" />
      <View style={styles.two}><Input containerStyle={{ flex: 1 }} label="Stock quantity" value={form.stock} onChangeText={update('stock')} keyboardType="number-pad" placeholder="0" /><Input containerStyle={{ flex: 1 }} label="Selling price (₦)" value={form.price} onChangeText={update('price')} keyboardType="decimal-pad" placeholder="0" /></View>
      <Input label="Cost price (₦, optional)" value={form.costPrice} onChangeText={update('costPrice')} keyboardType="decimal-pad" placeholder="0" />
      <Input label="Category" value={form.categoryName} onChangeText={update('categoryName')} placeholder={data?.categories.length ? `Existing: ${data.categories.slice(0, 3).join(', ')}` : 'e.g. Groceries'} />
      <Pressable onPress={() => setSupplierOpen(true)} style={({ pressed }) => [styles.select, { borderColor: theme.border, backgroundColor: theme.surface, opacity: pressed ? 0.72 : 1 }]}><View><AppText style={[type.bodyMedium, { color: theme.text }]}>Supplier</AppText><AppText style={[type.caption, { color: theme.textMuted, marginTop: 2 }]}>{selectedSupplier?.name || 'No supplier selected'}</AppText></View><ChevronDown size={18} color={theme.textSubtle} /></Pressable>
      <View style={styles.barcodeRow}><Input containerStyle={{ flex: 1 }} label="Barcode (optional)" value={form.barcode} onChangeText={update('barcode')} placeholder="Scan or enter barcode" /><IconButton label="Scan barcode" onPress={() => setScannerOpen(true)} icon={<Camera size={20} color={theme.brand} />} style={{ marginTop: 25 }} /></View>
      <View style={styles.two}><Input containerStyle={{ flex: 1 }} label="Pieces per pack" value={form.packSize} onChangeText={update('packSize')} keyboardType="number-pad" placeholder="e.g. 12" /><Input containerStyle={{ flex: 1 }} label="Pack unit" value={form.packName} onChangeText={update('packName')} placeholder="e.g. crate" /></View>
      <Input label="Wholesale price per pack (₦, optional)" value={form.packPrice} onChangeText={update('packPrice')} keyboardType="decimal-pad" placeholder="e.g. 5400" />
      {error ? <AppText style={[type.caption, { color: theme.danger }]}>{error}</AppText> : null}
      <Button label={productId ? 'Save changes' : 'Create product'} onPress={() => void save()} loading={saving} />
    </Card>
    <OptionSheet visible={supplierOpen} title="Choose supplier" value={form.supplierId} onClose={() => setSupplierOpen(false)} onSelect={update('supplierId')} options={[{ label: 'No supplier', value: '' }, ...(data?.suppliers || []).map((supplier) => ({ label: supplier.name, value: supplier.id, description: supplier.phone || supplier.email || undefined }))]} />
    <BarcodeScanner visible={scannerOpen} onClose={() => setScannerOpen(false)} onScan={(code) => { update('barcode')(code); setScannerOpen(false); }} />
  </Screen>;
}

function BarcodeScanner({ visible, onClose, onScan }: { visible: boolean; onClose: () => void; onScan: (code: string) => void }) {
  const { theme } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  useEffect(() => { if (visible) setScanned(false); }, [visible]);
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><View style={[styles.scanner, { backgroundColor: theme.background }]}><View style={styles.scannerTop}><AppText style={[type.heading, { color: theme.text }]}>Scan product barcode</AppText><Button label="Close" small variant="outline" onPress={onClose} /></View>{!permission ? <LoadingState label="Requesting camera permission…" /> : !permission.granted ? <View style={{ alignItems: 'center', gap: 14, padding: 24 }}><Barcode size={34} color={theme.brand} /><AppText style={[type.subheading, { color: theme.text, textAlign: 'center' }]}>Camera access is needed to scan a barcode.</AppText><Button label="Allow camera" onPress={() => void requestPermission()} /></View> : <View style={styles.cameraWrap}><CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'qr'] }} onBarcodeScanned={scanned ? undefined : ({ data }) => { setScanned(true); onScan(data); }} /><View pointerEvents="none" style={[styles.scanFrame, { borderColor: '#fff' }]} /></View>}<AppText style={[type.caption, { color: theme.textMuted, textAlign: 'center' }]}>Align the barcode inside the frame. It will be added to this product automatically.</AppText></View></Modal>;
}

export function SalesScreen() {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [scannerOpen, setScannerOpen] = useState(false);
  const { data: sales, loading, refreshing, error, refresh } = useResource(() => api.sales.getAll(), [currentShop?.id]);
  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (sales || [])
      .filter((sale) => !needle || [sale.orderId, sale.customer?.name, sale.customer?.phone, sale.staff?.name, sale.staff?.email].some((value) => value?.toLowerCase().includes(needle)))
      .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime());
  }, [sales, search]);
  const totalVolume = rows.reduce((total, sale) => total + asNumber(sale.totalAmount), 0);
  const onOrderScan = (code: string) => {
    const reference = orderReferenceFromCode(code);
    setScannerOpen(false);
    if (!reference) return Alert.alert('Invalid order code', 'The scanned code does not include an order reference.');
    router.push(`/sales/${encodeURIComponent(reference)}`);
  };
  if (loading && !sales) return <Screen><LoadingState label="Loading transactions…" /></Screen>;
  if (error && !sales) return <Screen><ErrorState message={error} onRetry={() => void refresh()} /></Screen>;
  return <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={theme.brand} />}>
    <PageHeader title="Sales" description={`${sales?.length || 0} live transactions`} action={<Button label="New sale" small icon={<Plus size={16} color="#fff" />} onPress={() => router.push('/sales/new')} />} />
    <View style={styles.salesActions}>
      <View style={[styles.viewToggle, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}><IconButton label="Card view" onPress={() => setViewMode('cards')} icon={<LayoutGrid size={17} color={viewMode === 'cards' ? theme.brand : theme.textSubtle} />} style={[styles.toggleButton, viewMode === 'cards' && { backgroundColor: theme.brandSoft, borderColor: theme.brand }]} /><IconButton label="Table view" onPress={() => setViewMode('table')} icon={<List size={17} color={viewMode === 'table' ? theme.brand : theme.textSubtle} />} style={[styles.toggleButton, viewMode === 'table' && { backgroundColor: theme.brandSoft, borderColor: theme.brand }]} /></View>
      <Button label="Scan QR" small variant="outline" icon={<QrCode size={15} color={theme.text} />} onPress={() => setScannerOpen(true)} />
      <Button label="Refresh" small variant="outline" icon={<RefreshCw size={15} color={theme.text} />} onPress={() => void refresh()} />
      <Button label="Report" small variant="secondary" icon={<FileText size={15} color={theme.brand} />} onPress={() => router.push('/reports/sales')} />
    </View>
    <View style={styles.salesMetrics}><MetricCard label="Transactions" value={String(rows.length)} icon={<ShoppingBag size={20} color={theme.brand} />} /><MetricCard label="Volume" value={formatCurrency(totalVolume)} tone="success" icon={<CircleDollarSign size={20} color={theme.success} />} /></View>
    <SearchField value={search} onChangeText={setSearch} placeholder="Search customer, order, phone or staff" style={styles.search} />
    {rows.length === 0 ? <EmptyState title={search ? 'No matching transactions' : 'No sales yet'} description={search ? 'Try a different order number, customer, phone or staff member.' : 'Record a sale from real inventory to see it here.'} action={!search ? <Button label="Record sale" small onPress={() => router.push('/sales/new')} /> : undefined} /> : viewMode === 'cards' ? <View style={{ gap: 10 }}>{rows.map((sale, index) => <SaleCard key={sale.id} sale={sale} showDay={index === 0 || saleDayLabel(sale.createdAt) !== saleDayLabel(rows[index - 1].createdAt)} />)}</View> : <SalesTable sales={rows} />}
    <OrderQrScanner visible={scannerOpen} onClose={() => setScannerOpen(false)} onScan={onOrderScan} />
  </Screen>;
}

function saleDayLabel(value: string) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (left: Date, right: Date) => left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth() && left.getDate() === right.getDate();
  if (sameDay(date, today)) return 'Today';
  if (sameDay(date, yesterday)) return 'Yesterday';
  return formatDate(value, { weekday: 'short', month: 'short', day: 'numeric' });
}

function SaleCard({ sale, showDay }: { sale: Sale; showDay: boolean }) {
  const { theme } = useTheme();
  const customer = sale.customer?.name || 'Walk-in customer';
  const initials = customer.split(/\s+/).slice(0, 2).map((part) => part.slice(0, 1)).join('').toUpperCase() || 'TX';
  const pending = sale.paymentStatus === 'pending';
  return <View style={{ gap: 7 }}>{showDay ? <View style={styles.dayDivider}><View style={[styles.dividerLine, { backgroundColor: theme.divider }]} /><AppText style={[type.label, { color: theme.textSubtle }]}>{saleDayLabel(sale.createdAt)}</AppText><View style={[styles.dividerLine, { backgroundColor: theme.divider }]} /></View> : null}<Card onPress={() => router.push(`/sales/${sale.id}`)} accessibilityLabel={`Open sale ${sale.orderId}`} style={styles.saleCard}><View style={styles.saleCardTop}><View style={[styles.saleAvatar, { backgroundColor: theme.brandSoft }]}><AppText style={[type.bodyMedium, { color: theme.brand }]}>{initials}</AppText></View><View style={{ flex: 1, minWidth: 0, gap: 2 }}><View style={styles.orderLine}><AppText style={[type.bodyMedium, { color: theme.text }]} numberOfLines={1}>#{sale.orderId}</AppText><StatusBadge status={sale.paymentStatus || sale.orderStatus || undefined} /></View><AppText style={[type.caption, { color: theme.textMuted }]} numberOfLines={1}>{customer}{sale.customer?.phone ? ` · ${sale.customer.phone}` : ''}</AppText><AppText style={[type.caption, { color: theme.textSubtle }]} numberOfLines={1}>Sold by {sale.staff?.name || '—'}</AppText></View></View><View style={styles.saleCardBottom}><View><AppText style={[type.caption, { color: theme.textMuted }]}>{formatDate(sale.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}</AppText></View><View style={{ alignItems: 'flex-end', gap: 2 }}><AppText style={[type.heading, { color: pending ? theme.warning : theme.success }]}>{formatCurrency(sale.totalAmount)}</AppText>{sale.paymentType === 'installment' ? <AppText style={[type.caption, { color: theme.textMuted }]}>Balance {formatCurrency(sale.outstandingBalance)}</AppText> : null}</View></View></Card></View>;
}

function SalesTable({ sales }: { sales: Sale[] }) {
  const { theme } = useTheme();
  return <Card style={{ paddingHorizontal: 0, paddingVertical: 2 }}><View style={[styles.tableHeader, { borderBottomColor: theme.divider }]}><AppText style={[type.label, { color: theme.textSubtle, flex: 1.1 }]}>ORDER</AppText><AppText style={[type.label, { color: theme.textSubtle, flex: 1.2 }]}>CUSTOMER</AppText><AppText style={[type.label, { color: theme.textSubtle, width: 88, textAlign: 'right' }]}>AMOUNT</AppText></View>{sales.map((sale, index) => <Pressable key={sale.id} onPress={() => router.push(`/sales/${sale.id}`)} style={({ pressed }) => [styles.tableRow, index !== sales.length - 1 && { borderBottomColor: theme.divider, borderBottomWidth: StyleSheet.hairlineWidth }, { opacity: pressed ? 0.7 : 1 }]}><View style={{ flex: 1.1, minWidth: 0 }}><AppText style={[type.bodyMedium, { color: theme.text }]} numberOfLines={1}>#{sale.orderId}</AppText><AppText style={[type.caption, { color: theme.textMuted }]} numberOfLines={1}>{formatDate(sale.createdAt)}</AppText></View><View style={{ flex: 1.2, minWidth: 0 }}><AppText style={[type.bodyMedium, { color: theme.text }]} numberOfLines={1}>{sale.customer?.name || 'Walk-in'}</AppText><StatusBadge status={sale.paymentStatus || sale.orderStatus || undefined} /></View><AppText style={[type.bodyMedium, { color: sale.paymentStatus === 'pending' ? theme.warning : theme.success, width: 88, textAlign: 'right' }]} numberOfLines={1}>{formatCurrency(sale.totalAmount)}</AppText></Pressable>)}</Card>;
}

function orderReferenceFromCode(raw: string) {
  const value = raw.trim();
  if (!value) return null;
  if (value.startsWith('SUPASHOP_ORDER|')) {
    const [, saleId, orderId] = value.split('|');
    return saleId || orderId || null;
  }
  try {
    const url = new URL(value);
    const match = url.pathname.match(/\/sales\/([^/?#]+)/i);
    if (match) return decodeURIComponent(match[1]);
  } catch {
    // A raw order reference is also a valid scan result.
  }
  return value;
}

function OrderQrScanner({ visible, onClose, onScan }: { visible: boolean; onClose: () => void; onScan: (code: string) => void }) {
  const { theme } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  useEffect(() => { if (visible) setScanned(false); }, [visible]);
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><View style={[styles.scanner, { backgroundColor: theme.background }]}><View style={styles.scannerTop}><AppText style={[type.heading, { color: theme.text }]}>Scan order QR</AppText><Button label="Close" small variant="outline" onPress={onClose} /></View>{!permission ? <LoadingState label="Requesting camera permission…" /> : !permission.granted ? <View style={{ alignItems: 'center', gap: 14, padding: 24 }}><QrCode size={34} color={theme.brand} /><AppText style={[type.subheading, { color: theme.text, textAlign: 'center' }]}>Camera access is needed to scan an order QR code.</AppText><Button label="Allow camera" onPress={() => void requestPermission()} /></View> : <View style={styles.cameraWrap}><CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={scanned ? undefined : ({ data }) => { setScanned(true); onScan(data); }} /><View pointerEvents="none" style={[styles.scanFrame, { borderColor: '#fff' }]} /></View>}<AppText style={[type.caption, { color: theme.textMuted, textAlign: 'center' }]}>Align the customer order QR inside the frame.</AppText></View></Modal>;
}

type CartLine = { product: Product; quantity: number };

function LegacySaleComposerScreen() {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ productId?: string | string[] }>();
  const initialProductId = Array.isArray(params.productId) ? params.productId[0] : params.productId;
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'bank_transfer' | 'card'>('cash');
  const [customerOpen, setCustomerOpen] = useState(false);
  const [methodOpen, setMethodOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data, loading } = useResource(async () => {
    const [products, customers] = await Promise.all([api.products.getAll(), api.customers.getAll()]);
    return { products, customers: customers.customers };
  }, [currentShop?.id]);
  const total = cart.reduce((sum, line) => sum + asNumber(line.product.price) * line.quantity, 0);
  const selectedCustomer = data?.customers.find((customer) => customer.id === customerId);
  const shownProducts = (data?.products || []).filter((product) => product.stock > 0 && product.name.toLowerCase().includes(search.toLowerCase()));
  useEffect(() => {
    if (!initialProductId || !data) return;
    const product = data.products.find((item) => item.id === initialProductId);
    if (!product || product.stock <= 0) return;
    setCart((current) => current.some((line) => line.product.id === product.id) ? current : [...current, { product, quantity: 1 }]);
  }, [data, initialProductId]);
  const changeLine = (product: Product, change: number) => setCart((current) => {
    const existing = current.find((line) => line.product.id === product.id);
    if (!existing && change <= 0) return current;
    if (!existing) return [...current, { product, quantity: Math.min(change, product.stock) }];
    const quantity = Math.max(0, Math.min(product.stock, existing.quantity + change));
    return quantity === 0 ? current.filter((line) => line.product.id !== product.id) : current.map((line) => line.product.id === product.id ? { ...line, quantity } : line);
  });
  const checkout = async () => {
    if (!cart.length) return setError('Add at least one product before recording this sale.');
    setSaving(true); setError(null);
    const payload = { items: cart.map((line) => ({ productId: line.product.id, quantity: line.quantity, price: asNumber(line.product.price) })), totalAmount: total, customerId: customerId || undefined, paymentType: 'full' as const, paymentMethod };
    try {
      const sale = await api.sales.create(payload);
      router.replace(`/sales/${sale.id}`);
    } catch (cause) {
      if (currentShop && isNetworkFailure(cause)) {
        await queueOfflineSale(currentShop.id, payload);
        setCart([]);
        setError('You are offline. This sale is safely queued and will sync automatically when the app reconnects.');
      } else {
        setError(cause instanceof Error ? cause.message : 'Unable to record sale.');
      }
    } finally { setSaving(false); }
  };
  if (loading && !data) return <Screen><LoadingState label="Loading products for sale…" /></Screen>;
  return <Screen><PageHeader title="New sale" description="Build this order from live inventory." back onBack={() => router.back()} /><Card style={{ gap: 12 }}><SearchField value={search} onChangeText={setSearch} placeholder="Find an in-stock product" /><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{shownProducts.slice(0, 25).map((product) => { const line = cart.find((item) => item.product.id === product.id); return <Pressable key={product.id} onPress={() => changeLine(product, 1)} style={({ pressed }) => [styles.productChip, { backgroundColor: line ? theme.brandSoft : theme.surfaceMuted, borderColor: line ? theme.brand : theme.border, opacity: pressed ? 0.7 : 1 }]}><AppText style={[type.bodyMedium, { color: line ? theme.brand : theme.text }]} numberOfLines={1}>{product.name}</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>{formatCurrency(product.price)} · {product.stock} available</AppText></Pressable>; })}</ScrollView></Card>
    <SectionHeading title={`Order (${cart.reduce((sum, line) => sum + line.quantity, 0)} item${cart.reduce((sum, line) => sum + line.quantity, 0) === 1 ? '' : 's'})`} />
    <Card style={{ paddingVertical: 2 }}>{cart.length === 0 ? <EmptyState title="Your order is empty" description="Tap a product above to add it to this live sale." /> : cart.map((line, index) => <View key={line.product.id} style={[styles.cartRow, index !== cart.length - 1 && { borderBottomColor: theme.divider, borderBottomWidth: StyleSheet.hairlineWidth }]}><View style={{ flex: 1 }}><AppText style={[type.bodyMedium, { color: theme.text }]}>{line.product.name}</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>{formatCurrency(line.product.price)} each</AppText></View><View style={styles.quantity}><IconButton label={`Remove one ${line.product.name}`} onPress={() => changeLine(line.product, -1)} icon={<Minus size={16} color={theme.text} />} style={styles.quantityButton} /><AppText style={[type.bodyMedium, { color: theme.text, minWidth: 20, textAlign: 'center' }]}>{line.quantity}</AppText><IconButton label={`Add one ${line.product.name}`} onPress={() => changeLine(line.product, 1)} icon={<Plus size={16} color={theme.text} />} style={styles.quantityButton} /></View><AppText style={[type.bodyMedium, { color: theme.text, width: 84, textAlign: 'right' }]}>{formatCurrency(asNumber(line.product.price) * line.quantity)}</AppText></View>)}</Card>
    <Card style={{ gap: 12 }}><Pressable onPress={() => setCustomerOpen(true)} style={styles.selectRow}><View><AppText style={[type.bodyMedium, { color: theme.text }]}>Customer</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>{selectedCustomer?.name || 'Walk-in customer'}</AppText></View><ChevronDown size={18} color={theme.textSubtle} /></Pressable><Pressable onPress={() => setMethodOpen(true)} style={styles.selectRow}><View><AppText style={[type.bodyMedium, { color: theme.text }]}>Payment method</AppText><AppText style={[type.caption, { color: theme.textMuted, textTransform: 'capitalize' }]}>{paymentMethod.replace('_', ' ')}</AppText></View><ChevronDown size={18} color={theme.textSubtle} /></Pressable><View style={[styles.total, { borderTopColor: theme.divider }]}><AppText style={[type.subheading, { color: theme.text }]}>Total</AppText><AppText style={[type.title, { color: theme.text }]}>{formatCurrency(total)}</AppText></View>{error ? <AppText style={[type.caption, { color: theme.danger }]}>{error}</AppText> : null}<Button label="Record sale" onPress={() => void checkout()} loading={saving} disabled={!cart.length} /></Card>
    <OptionSheet visible={customerOpen} title="Select customer" value={customerId} onClose={() => setCustomerOpen(false)} onSelect={setCustomerId} options={[{ label: 'Walk-in customer', value: '' }, ...(data?.customers || []).map((customer) => ({ label: customer.name, value: customer.id, description: customer.phone || customer.email || undefined }))]} />
    <OptionSheet visible={methodOpen} title="Payment method" value={paymentMethod} onClose={() => setMethodOpen(false)} onSelect={(value) => setPaymentMethod(value as typeof paymentMethod)} options={[{ label: 'Cash', value: 'cash' }, { label: 'Bank transfer', value: 'bank_transfer' }, { label: 'Card', value: 'card' }]} />
  </Screen>;
}

export function SaleComposerScreen() { return <FullSaleComposerScreen />; }

export function SaleDetailScreen({ saleId }: { saleId: string }) {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const { data: sale, loading, error, refresh } = useResource(() => api.sales.getById(saleId), [currentShop?.id, saleId]);
  const [paymentOpen, setPaymentOpen] = useState(false);
  if (loading && !sale) return <Screen><LoadingState label="Loading sale…" /></Screen>;
  if (error && !sale) return <Screen><ErrorState message={error} onRetry={() => void refresh()} /></Screen>;
  if (!sale) return <Screen><EmptyState title="Sale not found" description="This transaction is no longer available in the active shop." /></Screen>;
  const paid = asNumber(sale.amountPaid);
  const balance = asNumber(sale.outstandingBalance);
  const receipt = buildReceiptText(sale, currentShop?.name || 'SupaShop');
  const shareReceipt = async () => {
    try {
      await printPdf({ html: receiptPdfHtml({ shopName: currentShop?.name || 'Supashop', shopAddress: currentShop?.address, sale }) });
    } catch (cause) {
      Alert.alert('Unable to print receipt', cause instanceof Error ? cause.message : 'Try again.');
    }
  };
  const whatsappReceipt = () => {
    if (!sale.customer?.phone) return;
    const digits = sale.customer.phone.replace(/\D/g, '');
    const phone = digits.startsWith('0') ? `234${digits.slice(1)}` : digits;
    void Linking.openURL(`https://wa.me/${phone}?text=${encodeURIComponent(receipt)}`).catch(() => Alert.alert('SupaShop', 'Unable to open WhatsApp.'));
  };
  return <Screen><PageHeader title={`Order #${sale.orderId}`} description={`Sold on ${formatDate(sale.createdAt, { dateStyle: 'medium', timeStyle: 'short' })} by ${sale.staff?.name || '—'}`} back onBack={() => router.back()} /><Card style={{ gap: 13 }}><View style={styles.detailTop}><View style={{ flex: 1, minWidth: 0 }}><AppText style={[type.caption, { color: theme.textMuted }]}>ORDER ID</AppText><AppText style={[type.subheading, { color: theme.text }]} numberOfLines={1}>#{sale.orderId}</AppText></View><StatusBadge status={sale.paymentStatus || sale.orderStatus || undefined} /></View><View style={styles.saleCustomerLine}><View style={[styles.saleAvatar, { backgroundColor: theme.brandSoft }]}><AppText style={[type.bodyMedium, { color: theme.brand }]}>{(sale.customer?.name || 'Walk-in').slice(0, 1).toUpperCase()}</AppText></View><View style={{ flex: 1, minWidth: 0 }}><AppText style={[type.caption, { color: theme.textMuted }]}>SOLD TO</AppText><AppText style={[type.bodyMedium, { color: theme.text }]} numberOfLines={1}>{sale.customer?.name || 'Walk-in customer'}</AppText>{sale.customer?.phone ? <AppText style={[type.caption, { color: theme.textMuted }]}>{sale.customer.phone}</AppText> : null}</View></View><View style={styles.saleDetailActions}>{balance > 0 ? <Button label="Record payment" small variant="secondary" onPress={() => setPaymentOpen(true)} style={{ flex: 1 }} /> : null}<Button label="Receipt PDF" small variant="outline" icon={<Download size={15} color={theme.text} />} onPress={() => void shareReceipt()} style={{ flex: 1 }} />{sale.customer?.phone ? <Button label="WhatsApp" small icon={<MessageCircle size={15} color="#fff" />} onPress={whatsappReceipt} style={{ flex: 1 }} /> : null}</View></Card><SectionHeading title="Order items" /><Card style={{ paddingHorizontal: 0, paddingVertical: 2 }}>{(sale.saleItems || []).length === 0 ? <EmptyState title="No item lines" description="The sale has no readable item data." /> : <><View style={[styles.saleItemHeader, { borderBottomColor: theme.divider }]}><AppText style={[type.label, { color: theme.textSubtle, flex: 1.2 }]}>PRODUCT</AppText><AppText style={[type.label, { color: theme.textSubtle, width: 34, textAlign: 'center' }]}>QTY</AppText><AppText style={[type.label, { color: theme.textSubtle, width: 76, textAlign: 'right' }]}>TOTAL</AppText></View>{(sale.saleItems || []).map((item, index, items) => { const discount = Number(item.discountPercent || 0); const lineTotal = asNumber(item.price) * item.quantity * (1 - discount / 100); return <View key={item.id} style={[styles.saleItemRow, index !== items.length - 1 && { borderBottomColor: theme.divider, borderBottomWidth: StyleSheet.hairlineWidth }]}><View style={{ flex: 1.2, minWidth: 0 }}><AppText style={[type.bodyMedium, { color: theme.text }]} numberOfLines={1}>{item.product?.name || 'Product'}</AppText><AppText style={[type.caption, { color: theme.textMuted }]} numberOfLines={1}>{formatCurrency(item.price)} each{discount ? ` · ${discount}% discount` : ''}</AppText></View><AppText style={[type.bodyMedium, { color: theme.text, width: 34, textAlign: 'center' }]}>{item.quantity}</AppText><AppText style={[type.bodyMedium, { color: theme.text, width: 76, textAlign: 'right' }]} numberOfLines={1}>{formatCurrency(lineTotal)}</AppText></View>; })}<View style={[styles.saleTotalRow, { borderTopColor: theme.divider }]}><AppText style={[type.subheading, { color: theme.text }]}>Total</AppText><AppText style={[type.title, { color: theme.text }]}>{formatCurrency(sale.totalAmount)}</AppText></View></>}</Card><SectionHeading title="Payment information" /><Card style={{ gap: 12 }}><View style={styles.paymentInfoGrid}><SaleInfo label="Payment type" value={`${sale.paymentType || 'full'} payment`} /><SaleInfo label="Payment method" value={(sale.paymentMethod || 'cash').replace('_', ' ')} /><SaleInfo label="Payment status" value={sale.paymentStatus || sale.orderStatus || '—'} /><SaleInfo label="Amount paid" value={formatCurrency(paid || (balance === 0 ? sale.totalAmount : 0))} /></View><View style={[styles.amountRow, { borderTopColor: theme.divider }]}><View><AppText style={[type.caption, { color: theme.textMuted }]}>OUTSTANDING BALANCE</AppText><AppText style={[type.heading, { color: balance > 0 ? theme.warning : theme.success }]}>{formatCurrency(balance)}</AppText></View>{balance > 0 ? <Button label="Record payment" small onPress={() => setPaymentOpen(true)} /> : null}</View>{sale.proofOfPayment ? <Pressable onPress={() => void Linking.openURL(sale.proofOfPayment!)} style={{ gap: 7 }}><AppText style={[type.bodyMedium, { color: theme.text }]}>Payment receipt</AppText><Image source={{ uri: sale.proofOfPayment }} style={styles.paymentProof} resizeMode="contain" /><AppText style={[type.caption, { color: theme.textMuted }]}>Tap to view full-size proof of payment.</AppText></Pressable> : null}</Card>{(sale.installments || []).length ? <><SectionHeading title="Installment history" /><Card style={{ paddingVertical: 2 }}>{sale.installments?.map((installment, index, items) => <ListRow key={installment.id} title={formatCurrency(installment.amount)} subtitle={`${installment.paymentMethod.replace('_', ' ')} · ${formatDate(installment.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}${installment.notes ? ` · ${installment.notes}` : ''}`} last={index === (items?.length || 1) - 1} right={installment.proofOfPayment ? <FileImage size={18} color={theme.success} /> : undefined} />)}</Card></> : null}<PaymentModal visible={paymentOpen} sale={sale} onClose={() => setPaymentOpen(false)} onSaved={() => void refresh()} /></Screen>;
}

function SaleInfo({ label, value }: { label: string; value: string }) { const { theme } = useTheme(); return <View style={{ width: '46%', minWidth: 0, gap: 3 }}><AppText style={[type.caption, { color: theme.textMuted }]}>{label}</AppText><AppText style={[type.bodyMedium, { color: theme.text, textTransform: 'capitalize' }]} numberOfLines={2}>{value}</AppText></View>; }

function buildReceiptText(sale: Sale, shopName: string) {
  const lines = (sale.saleItems || []).map((item) => {
    const unit = { quantity: item.quantity, unitMode: item.unitMode, packQuantity: item.packQuantity, packSize: item.packSize, packName: item.packName, packPrice: item.packPrice, price: item.price };
    return `${item.product?.name || 'Product'} — ${formatSaleQuantity(unit)} @ ${formatCurrency(getSaleUnitPrice(unit))}/${item.unitMode === 'pack' ? (item.packName || 'pack') : 'pc'} — ${formatCurrency(getSaleLineTotal(unit))}`;
  });
  return [`RECEIPT FROM ${shopName}`, `Date: ${formatDate(sale.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}`, `Order ID: #${sale.orderId}`, `Customer: ${sale.customer?.name || 'Walk-in customer'}`, '', 'ITEMS', ...lines, '', `TOTAL: ${formatCurrency(sale.totalAmount)}`, `Payment status: ${sale.paymentStatus || sale.orderStatus || '—'}`, `Paid: ${formatCurrency(sale.amountPaid)}`, `Balance: ${formatCurrency(sale.outstandingBalance)}`, '', 'Thank you for your patronage!'].join('\n');
}

function PaymentModal({ visible, sale, onClose, onSaved }: { visible: boolean; sale: Sale; onClose: () => void; onSaved: () => void }) {
  const { theme } = useTheme();
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [method, setMethod] = useState<'cash' | 'bank_transfer' | 'card'>('cash');
  const [proof, setProof] = useState<{ uri: string; name: string; type: string; url?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pickProof = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.85 });
    if (result.canceled) return;
    const asset = result.assets[0];
    setProof({ uri: asset.uri, name: asset.fileName || `payment-proof-${Date.now()}.jpg`, type: asset.mimeType || 'image/jpeg' });
  };
  const save = async () => {
    const value = asNumber(amount);
    if (value <= 0) return setError('Enter a valid payment amount.');
    if (value > asNumber(sale.outstandingBalance)) return setError('Payment cannot exceed the outstanding balance.');
    setSaving(true); setError(null);
    try {
      let proofOfPayment: string | undefined;
      if (proof) proofOfPayment = (await api.storefront.uploadProof(proof, sale.id)).url;
      await api.sales.updatePayment(sale.id, { amountPaid: value, paymentMethod: method, notes: notes.trim() || undefined, proofOfPayment });
      onClose(); onSaved();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to record payment.'); } finally { setSaving(false); }
  };
  return <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}><Pressable style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]} onPress={onClose} /><View style={[styles.paymentSheet, { backgroundColor: theme.surface }]}><View style={styles.modalTitle}><AppText style={[type.heading, { color: theme.text }]}>Add payment</AppText><Button label="Close" small variant="ghost" onPress={onClose} /></View><Input label={`Amount (max ${formatCurrency(sale.outstandingBalance)})`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0" /><View style={styles.methodRow}>{(['cash', 'bank_transfer', 'card'] as const).map((value) => <Pressable key={value} onPress={() => setMethod(value)} style={[styles.method, { borderColor: method === value ? theme.brand : theme.border, backgroundColor: method === value ? theme.brandSoft : 'transparent' }]}><AppText style={[type.label, { color: method === value ? theme.brand : theme.text, textTransform: 'capitalize' }]}>{value.replace('_', ' ')}</AppText></Pressable>)}</View><Input label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="Payment note" multiline style={{ minHeight: 70, textAlignVertical: 'top' }} /><Button label={proof ? 'Change proof image' : 'Attach proof image'} variant="outline" icon={<FileImage size={16} color={theme.text} />} onPress={() => void pickProof()} />{proof ? <AppText style={[type.caption, { color: theme.success }]}>Proof image ready to upload.</AppText> : null}{error ? <AppText style={[type.caption, { color: theme.danger }]}>{error}</AppText> : null}<Button label="Save payment" loading={saving} onPress={() => void save()} /></View></Modal>;
}

const styles = StyleSheet.create({
  toolbar: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  productActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7 },
  salesActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7 },
  viewToggle: { flexDirection: 'row', alignItems: 'center', gap: 2, padding: 3, borderWidth: 1, borderRadius: radius.md },
  toggleButton: { width: 32, height: 32, borderRadius: 8 },
  search: { flex: 1, minWidth: 0 },
  summary: { flexDirection: 'row', gap: 8 },
  productGrid: { width: '100%', alignSelf: 'stretch', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  productCard: { width: '100%', padding: 0, overflow: 'hidden', gap: 0 },
  productHero: { height: 98, alignItems: 'center', justifyContent: 'center', gap: 3, position: 'relative' },
  categoryBadge: { position: 'absolute', left: 8, bottom: 8, maxWidth: '82%', backgroundColor: 'rgba(255,255,255,0.92)', paddingHorizontal: 7, paddingVertical: 3, borderRadius: radius.pill },
  stockBadge: { alignSelf: 'flex-start', paddingHorizontal: 7, paddingVertical: 3, borderRadius: radius.pill },
  productListRow: { minHeight: 78, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 10 },
  rowEditButton: { width: 30, height: 30, borderRadius: 8 },
  productGlyph: { width: 44, height: 44, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  two: { flexDirection: 'row', gap: 10 },
  barcodeRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  select: { minHeight: 56, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 13, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scanner: { flex: 1, padding: 20, paddingTop: 56, gap: 18 },
  scannerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cameraWrap: { flex: 1, minHeight: 280, borderRadius: radius.xl, overflow: 'hidden', position: 'relative' },
  scanFrame: { position: 'absolute', left: '10%', right: '10%', top: '35%', height: 130, borderRadius: 16, borderWidth: 2 },
  productChip: { width: 160, minHeight: 62, borderWidth: 1, borderRadius: radius.md, padding: 10, gap: 3 },
  cartRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 2 },
  quantity: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  quantityButton: { width: 29, height: 29, borderRadius: 8 },
  selectRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  total: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  detailTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  amountRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  saleCustomerLine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  saleDetailActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  saleItemHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth },
  saleItemRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  saleTotalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 12 },
  paymentInfoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  paymentProof: { width: '100%', height: 190, borderRadius: radius.md, backgroundColor: '#f3f4f6' },
  salesMetrics: { flexDirection: 'row', gap: 8 },
  dayDivider: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  dividerLine: { height: StyleSheet.hairlineWidth, flex: 1 },
  saleCard: { gap: 12 },
  saleCardTop: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  saleAvatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  orderLine: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  saleCardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 },
  tableHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth },
  tableRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  paymentSheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingBottom: 32, gap: 12 },
  modalTitle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  methodRow: { flexDirection: 'row', gap: 7 },
  method: { flex: 1, minHeight: 38, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
});
