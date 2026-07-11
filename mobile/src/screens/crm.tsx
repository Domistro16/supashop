import { useEffect, useMemo, useState } from 'react';
import { Linking, Modal, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowDownUp, Building2, Edit3, Mail, MapPin, MessageCircle, Phone, Plus, Star, Tag, Trash2, Users } from 'lucide-react-native';
import { api, Customer, formatCurrency, formatDate, Supplier } from '@/lib/api';
import { useResource } from '@/hooks/useResource';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { AppText, Button, Card, EmptyState, ErrorState, IconButton, Input, ListRow, LoadingState, MetricCard, OptionSheet, PageHeader, Screen, SearchField, SectionHeading, StatusBadge, confirm } from '@/components/ui';
import { radius, type } from '@/theme/tokens';

const text = (value?: string | null) => value || '—';
const safeOpen = (url: string) => { void Linking.openURL(url).catch(() => undefined); };

function whatsappUrl(phone: string, message: string) {
  const digits = phone.replace(/\D/g, '');
  const international = digits.startsWith('0') ? `234${digits.slice(1)}` : digits;
  return `https://wa.me/${international}?text=${encodeURIComponent(message)}`;
}

const customerSortOptions = [
  { value: 'createdAt-desc', label: 'Newest first' },
  { value: 'createdAt-asc', label: 'Oldest first' },
  { value: 'name-asc', label: 'Name (A–Z)' },
  { value: 'name-desc', label: 'Name (Z–A)' },
  { value: 'totalSpent-desc', label: 'Highest spend' },
  { value: 'visitCount-desc', label: 'Most visits' },
  { value: 'lastVisit-desc', label: 'Most recent visit' },
] as const;

const supplierSortOptions = [
  { value: 'createdAt-desc', label: 'Newest first' },
  { value: 'createdAt-asc', label: 'Oldest first' },
  { value: 'name-asc', label: 'Name (A–Z)' },
  { value: 'name-desc', label: 'Name (Z–A)' },
  { value: 'totalOrders-desc', label: 'Most orders' },
  { value: 'totalSpent-desc', label: 'Highest spend' },
] as const;

export function CustomersScreen() {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<(typeof customerSortOptions)[number]['value']>('createdAt-desc');
  const [sortOpen, setSortOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [sortBy, sortOrder] = sort.split('-');
  const { data, loading, refreshing, error, refresh } = useResource(async () => {
    const [customers, stats] = await Promise.all([
      api.customers.getAll({ sortBy, sortOrder }),
      api.customers.stats(),
    ]);
    return { customers: customers.customers, stats };
  }, [currentShop?.id, sortBy, sortOrder]);
  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return data?.customers || [];
    return (data?.customers || []).filter((customer) => [customer.name, customer.phone, customer.email, ...customer.tags]
      .some((value) => value?.toLowerCase().includes(needle)));
  }, [data?.customers, search]);
  const remove = (customer: Customer) => confirm(
    'Delete customer?',
    `${customer.name} will be removed. Historical sales are retained by the backend.`,
    () => {
      setDeletingId(customer.id);
      void api.customers.remove(customer.id)
        .then(() => refresh())
        .finally(() => setDeletingId(null));
    },
    true,
  );

  if (loading && !data) return <Screen><LoadingState label="Loading customers…" /></Screen>;
  if (error && !data) return <Screen><ErrorState message={error} onRetry={() => void refresh()} /></Screen>;

  return <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={theme.brand} />}>
    <PageHeader title="Customers" description={`${data?.stats.totalCustomers || 0} people in your customer base`} action={<Button label="Add" small icon={<Plus size={16} color="#fff" />} onPress={() => router.push('/customers/new')} />} />
    <View style={styles.metrics}>
      <MetricCard label="Total customers" value={String(data?.stats.totalCustomers || 0)} icon={<Users size={20} color={theme.brand} />} />
      <MetricCard label="New this month" value={String(data?.stats.newCustomersThisMonth || 0)} tone="success" icon={<Plus size={20} color={theme.success} />} />
      <MetricCard label="Average value" value={formatCurrency(data?.stats.avgCustomerValue || 0)} tone="warning" icon={<Star size={20} color={theme.warning} />} />
    </View>
    <View style={styles.filters}>
      <SearchField value={search} onChangeText={setSearch} placeholder="Search name, phone, email or tag" style={styles.search} />
      <Button label="Sort" small variant="outline" icon={<ArrowDownUp size={15} color={theme.text} />} onPress={() => setSortOpen(true)} />
    </View>
    <Card style={{ paddingVertical: 2 }}>
      {rows.length === 0 ? <EmptyState title={search ? 'No matching customers' : 'No customers yet'} description={search ? 'Try a different customer detail.' : 'Create a customer to track visits, purchases and loyalty.'} action={!search ? <Button label="Add customer" small onPress={() => router.push('/customers/new')} /> : undefined} /> : rows.map((customer, index) => (
        <CustomerRow key={customer.id} customer={customer} last={index === rows.length - 1} deleting={deletingId === customer.id} onDelete={() => remove(customer)} />
      ))}
    </Card>
    <OptionSheet visible={sortOpen} title="Sort customers" value={sort} onClose={() => setSortOpen(false)} onSelect={(value) => setSort(value as typeof sort)} options={customerSortOptions.map((option) => ({ ...option }))} />
  </Screen>;
}

function CustomerRow({ customer, last, deleting, onDelete }: { customer: Customer; last: boolean; deleting: boolean; onDelete: () => void }) {
  const { theme } = useTheme();
  return <Pressable accessibilityRole="button" onPress={() => router.push(`/customers/${customer.id}`)} style={({ pressed }) => [styles.recordRow, !last && { borderBottomColor: theme.divider, borderBottomWidth: StyleSheet.hairlineWidth }, { opacity: pressed ? 0.72 : 1 }]}>
    <View style={[styles.avatar, { backgroundColor: theme.brandSoft }]}><AppText style={[type.subheading, { color: theme.brand }]}>{customer.name.slice(0, 1).toUpperCase()}</AppText></View>
    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
      <View style={styles.rowTitle}><AppText style={[type.bodyMedium, { color: theme.text, flexShrink: 1 }]} numberOfLines={1}>{customer.name}</AppText>{customer.loyaltyPoint ? <StatusBadge status={customer.loyaltyPoint.tier} label={`${customer.loyaltyPoint.points} pts`} /> : null}</View>
      <AppText style={[type.caption, { color: theme.textMuted }]} numberOfLines={1}>{[customer.phone, customer.email].filter(Boolean).join(' · ') || `${customer.visitCount} visit(s)`}</AppText>
      {customer.tags.length ? <AppText style={[type.caption, { color: theme.textSubtle }]} numberOfLines={1}>{customer.tags.join(' · ')}</AppText> : null}
      <View style={styles.rowMeta}><AppText style={[type.caption, { color: theme.text }]}>{formatCurrency(customer.totalSpent)}</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>{customer.lastVisit ? `Last visit ${formatDate(customer.lastVisit)}` : 'No visits yet'}</AppText></View>
    </View>
    <View style={styles.rowActions}>
      <IconButton label={`Edit ${customer.name}`} onPress={() => router.push(`/customers/${customer.id}/edit`)} icon={<Edit3 size={16} color={theme.brand} />} style={styles.rowActionButton} />
      <IconButton label={`Delete ${customer.name}`} onPress={onDelete} icon={<Trash2 size={16} color={theme.danger} />} style={styles.rowActionButton} />
    </View>
  </Pressable>;
}

type CustomerForm = { name: string; email: string; phone: string; address: string; notes: string; tags: string };
const emptyCustomer: CustomerForm = { name: '', email: '', phone: '', address: '', notes: '', tags: '' };

export function CustomerEditorScreen({ customerId }: { customerId?: string }) {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const [form, setForm] = useState<CustomerForm>(emptyCustomer);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data: customer, loading } = useResource(() => customerId ? api.customers.getById(customerId).then((result) => result.customer) : Promise.resolve(null), [currentShop?.id, customerId]);
  useEffect(() => { if (customer) setForm({ name: customer.name, email: customer.email || '', phone: customer.phone || '', address: customer.address || '', notes: customer.notes || '', tags: customer.tags.join(', ') }); }, [customer]);
  const update = (key: keyof CustomerForm) => (value: string) => setForm((current) => ({ ...current, [key]: value }));
  const save = async () => {
    if (!form.name.trim()) return setError('Customer name is required.');
    setSaving(true); setError(null);
    const payload = { name: form.name.trim(), email: form.email.trim() || undefined, phone: form.phone.trim() || undefined, address: form.address.trim() || undefined, notes: form.notes.trim() || undefined, tags: form.tags.split(',').map((tag) => tag.trim()).filter(Boolean) };
    try { if (customerId) await api.customers.update(customerId, payload); else await api.customers.create(payload); router.replace(customerId ? `/customers/${customerId}` : '/customers'); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save customer.'); } finally { setSaving(false); }
  };
  const remove = () => confirm('Delete customer?', `${form.name || 'This customer'} and their profile will be removed. Historical sale records are retained by the backend.`, () => { if (customerId) void api.customers.remove(customerId).then(() => router.replace('/customers')).catch((cause) => setError(cause instanceof Error ? cause.message : 'Unable to delete customer.')); }, true);
  if (loading && customerId && !customer) return <Screen><LoadingState label="Opening customer…" /></Screen>;
  return <Screen><PageHeader title={customerId ? 'Edit customer' : 'Add customer'} description="Customer records sync directly with the active shop." back onBack={() => router.back()} action={customerId ? <IconButton label="Delete customer" onPress={remove} icon={<Trash2 size={18} color={theme.danger} />} /> : undefined} /><Card style={{ gap: 14 }}><Input label="Full name" value={form.name} onChangeText={update('name')} placeholder="Customer name" /><View style={styles.two}><Input containerStyle={{ flex: 1, minWidth: 0 }} label="Phone" value={form.phone} onChangeText={update('phone')} keyboardType="phone-pad" placeholder="080…" /><Input containerStyle={{ flex: 1, minWidth: 0 }} label="Email" value={form.email} onChangeText={update('email')} autoCapitalize="none" keyboardType="email-address" placeholder="name@email.com" /></View><Input label="Address" value={form.address} onChangeText={update('address')} placeholder="Address" /><Input label="Tags" value={form.tags} onChangeText={update('tags')} placeholder="Comma-separated, e.g. VIP, wholesale" /><Input label="Notes" value={form.notes} onChangeText={update('notes')} placeholder="Private customer notes" multiline style={styles.textarea} />{error ? <AppText style={[type.caption, { color: theme.danger }]}>{error}</AppText> : null}<Button label={customerId ? 'Save changes' : 'Create customer'} loading={saving} onPress={() => void save()} /></Card></Screen>;
}

export function CustomerDetailScreen({ customerId }: { customerId: string }) {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const { data: customer, loading, error, refresh } = useResource(() => api.customers.getById(customerId).then((result) => result.customer), [currentShop?.id, customerId]);
  const [loyaltyOpen, setLoyaltyOpen] = useState(false);
  const remove = () => confirm('Delete customer?', `${customer?.name || 'This customer'} will be removed. Historical sale records are retained by the backend.`, () => { if (customer) void api.customers.remove(customer.id).then(() => router.replace('/customers')); }, true);
  if (loading && !customer) return <Screen><LoadingState label="Loading customer profile…" /></Screen>;
  if (error && !customer) return <Screen><ErrorState message={error} onRetry={() => void refresh()} /></Screen>;
  if (!customer) return <Screen><EmptyState title="Customer not found" description="This customer may have been removed or belongs to another shop." /></Screen>;
  const averageValue = customer.visitCount ? Number(customer.totalSpent) / customer.visitCount : 0;
  return <Screen><PageHeader title={customer.name} description={`Customer since ${formatDate(customer.createdAt)}`} back onBack={() => router.back()} action={<View style={styles.headerActions}><IconButton label="Edit customer" onPress={() => router.push(`/customers/${customer.id}/edit`)} icon={<Edit3 size={17} color={theme.brand} />} /><IconButton label="Delete customer" onPress={remove} icon={<Trash2 size={17} color={theme.danger} />} /></View>} /><Card style={{ gap: 14 }}><View style={styles.profileTop}><View style={[styles.largeAvatar, { backgroundColor: theme.brandSoft }]}><AppText style={[type.title, { color: theme.brand }]}>{customer.name.slice(0, 1).toUpperCase()}</AppText></View><View style={{ flex: 1, minWidth: 0, gap: 3 }}><AppText style={[type.heading, { color: theme.text }]} numberOfLines={1}>{customer.name}</AppText>{customer.loyaltyPoint ? <StatusBadge status={customer.loyaltyPoint.tier} label={`${customer.loyaltyPoint.tier.toUpperCase()} · ${customer.loyaltyPoint.points} pts`} /> : null}{customer.tags.length ? <AppText style={[type.caption, { color: theme.textMuted }]} numberOfLines={1}>{customer.tags.join(' · ')}</AppText> : null}</View></View><View style={styles.detailMetrics}><MetricCard label="Total spent" value={formatCurrency(customer.totalSpent)} tone="brand" style={styles.halfMetric} /><MetricCard label="Visits" value={String(customer.visitCount)} tone="success" style={styles.halfMetric} /><MetricCard label="Last visit" value={customer.lastVisit ? formatDate(customer.lastVisit) : 'Never'} tone="warning" style={styles.halfMetric} /><MetricCard label="Average order" value={formatCurrency(averageValue)} style={styles.halfMetric} /></View>{customer.loyaltyPoint ? <Button label="Adjust loyalty points" variant="secondary" onPress={() => setLoyaltyOpen(true)} /> : null}</Card><SectionHeading title="Contact information" /><Card style={{ paddingVertical: 2 }}>{customer.phone ? <ListRow title="Phone" subtitle={customer.phone} onPress={() => safeOpen(`tel:${customer.phone}`)} icon={<Phone size={18} color={theme.brand} />} /> : null}{customer.email ? <ListRow title="Email" subtitle={customer.email} onPress={() => safeOpen(`mailto:${customer.email}`)} icon={<Mail size={18} color={theme.brand} />} /> : null}{customer.phone ? <ListRow title="Message on WhatsApp" subtitle="Send a customer follow-up" onPress={() => safeOpen(whatsappUrl(customer.phone!, `Hello ${customer.name}, this is ${currentShop?.name || 'your SupaShop store'}.`))} icon={<MessageCircle size={18} color={theme.success} />} /> : null}<ListRow title="Address" subtitle={text(customer.address)} icon={<MapPin size={18} color={theme.brand} />} last={!customer.notes} />{customer.notes ? <ListRow title="Notes" subtitle={customer.notes} icon={<Edit3 size={18} color={theme.brand} />} last /> : null}</Card><SectionHeading title="Account information" /><Card style={{ paddingVertical: 2 }}><ListRow title="Customer since" subtitle={formatDate(customer.createdAt, { dateStyle: 'long' })} icon={<Users size={18} color={theme.brand} />} /><ListRow title="Last updated" subtitle={formatDate(customer.updatedAt, { dateStyle: 'long' })} icon={<Edit3 size={18} color={theme.brand} />} /><ListRow title="Purchases" subtitle={`${customer._count?.sales || customer.visitCount} total purchase${(customer._count?.sales || customer.visitCount) === 1 ? '' : 's'}`} icon={<Tag size={18} color={theme.brand} />} last /></Card><LoyaltyModal visible={loyaltyOpen} customer={customer} onClose={() => setLoyaltyOpen(false)} onSaved={() => void refresh()} /></Screen>;
}

function LoyaltyModal({ visible, customer, onClose, onSaved }: { visible: boolean; customer: Customer; onClose: () => void; onSaved: () => void }) {
  const { theme } = useTheme();
  const [points, setPoints] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => { const delta = Number(points); if (!Number.isInteger(delta) || delta === 0) return setError('Enter a whole, non-zero point adjustment (e.g. 20 or -10).'); setSaving(true); setError(null); try { await api.customers.adjustLoyalty(customer.id, delta, reason.trim() || undefined); onClose(); onSaved(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to adjust points.'); } finally { setSaving(false); } };
  return <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}><Pressable style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]} onPress={onClose} /><View style={[styles.sheet, { backgroundColor: theme.surface }]}><View style={styles.modalHeading}><AppText style={[type.heading, { color: theme.text }]}>Adjust loyalty points</AppText><Button label="Close" variant="ghost" small onPress={onClose} /></View><AppText style={{ color: theme.textMuted }}>{customer.name} currently has {customer.loyaltyPoint?.points || 0} points.</AppText><Input label="Points to add or remove" value={points} onChangeText={setPoints} keyboardType="numbers-and-punctuation" placeholder="e.g. 20 or -10" /><Input label="Reason (optional)" value={reason} onChangeText={setReason} placeholder="Why are points changing?" />{error ? <AppText style={[type.caption, { color: theme.danger }]}>{error}</AppText> : null}<Button label="Save adjustment" loading={saving} onPress={() => void save()} /></View></Modal>;
}

export function SuppliersScreen() {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<(typeof supplierSortOptions)[number]['value']>('createdAt-desc');
  const [sortOpen, setSortOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [sortBy, sortOrder] = sort.split('-');
  const { data, loading, refreshing, error, refresh } = useResource(async () => {
    const [suppliers, stats] = await Promise.all([
      api.suppliers.getAll({ sortBy, sortOrder }),
      api.suppliers.stats(),
    ]);
    return { suppliers: suppliers.suppliers, stats };
  }, [currentShop?.id, sortBy, sortOrder]);
  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return data?.suppliers || [];
    return (data?.suppliers || []).filter((supplier) => [supplier.name, supplier.email, supplier.phone, supplier.contactPerson]
      .some((value) => value?.toLowerCase().includes(needle)));
  }, [data?.suppliers, search]);
  const remove = (supplier: Supplier) => confirm(
    'Delete supplier?',
    `${supplier.name} will be removed. Products linked to it keep their inventory records.`,
    () => {
      setDeletingId(supplier.id);
      void api.suppliers.remove(supplier.id)
        .then(() => refresh())
        .finally(() => setDeletingId(null));
    },
    true,
  );
  if (loading && !data) return <Screen><LoadingState label="Loading suppliers…" /></Screen>;
  if (error && !data) return <Screen><ErrorState message={error} onRetry={() => void refresh()} /></Screen>;
  return <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={theme.brand} />}>
    <PageHeader title="Suppliers" description={`${data?.stats.totalSuppliers || 0} suppliers connected to inventory`} action={<Button label="Add" small icon={<Plus size={16} color="#fff" />} onPress={() => router.push('/suppliers/new')} />} />
    <View style={styles.metrics}>
      <MetricCard label="Suppliers" value={String(data?.stats.totalSuppliers || 0)} icon={<Building2 size={20} color={theme.brand} />} />
      <MetricCard label="Active" value={String(data?.stats.activeSuppliers || 0)} tone="success" icon={<Star size={20} color={theme.success} />} />
      <MetricCard label="Linked products" value={String(data?.stats.totalProducts || 0)} tone="warning" icon={<Tag size={20} color={theme.warning} />} />
    </View>
    <View style={styles.filters}>
      <SearchField value={search} onChangeText={setSearch} placeholder="Search supplier or contact" style={styles.search} />
      <Button label="Sort" small variant="outline" icon={<ArrowDownUp size={15} color={theme.text} />} onPress={() => setSortOpen(true)} />
    </View>
    <Card style={{ paddingVertical: 2 }}>{rows.length === 0 ? <EmptyState title={search ? 'No matching suppliers' : 'No suppliers yet'} description={search ? 'Try a different name or contact detail.' : 'Add a supplier to link products and purchase orders.'} action={!search ? <Button label="Add supplier" small onPress={() => router.push('/suppliers/new')} /> : undefined} /> : rows.map((supplier, index) => <SupplierRow key={supplier.id} supplier={supplier} last={index === rows.length - 1} deleting={deletingId === supplier.id} onDelete={() => remove(supplier)} />)}</Card>
    <OptionSheet visible={sortOpen} title="Sort suppliers" value={sort} onClose={() => setSortOpen(false)} onSelect={(value) => setSort(value as typeof sort)} options={supplierSortOptions.map((option) => ({ ...option }))} />
  </Screen>;
}

function SupplierRow({ supplier, last, deleting, onDelete }: { supplier: Supplier; last: boolean; deleting: boolean; onDelete: () => void }) {
  const { theme } = useTheme();
  return <Pressable accessibilityRole="button" onPress={() => router.push(`/suppliers/${supplier.id}`)} style={({ pressed }) => [styles.recordRow, !last && { borderBottomColor: theme.divider, borderBottomWidth: StyleSheet.hairlineWidth }, { opacity: pressed ? 0.72 : 1 }]}>
    <View style={[styles.avatar, { backgroundColor: theme.brandSoft }]}><Building2 size={19} color={theme.brand} /></View>
    <View style={{ flex: 1, minWidth: 0, gap: 3 }}><AppText style={[type.bodyMedium, { color: theme.text }]} numberOfLines={1}>{supplier.name}</AppText><AppText style={[type.caption, { color: theme.textMuted }]} numberOfLines={1}>{[supplier.contactPerson, supplier.phone || supplier.email].filter(Boolean).join(' · ') || 'No contact details'}</AppText><View style={styles.rowMeta}><AppText style={[type.caption, { color: theme.text }]}>{supplier._count?.products || 0} product{(supplier._count?.products || 0) === 1 ? '' : 's'} · {formatCurrency(supplier.totalSpent)}</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>{supplier.lastOrder ? `Last order ${formatDate(supplier.lastOrder)}` : 'No orders yet'}</AppText></View></View>
    <View style={styles.rowActions}><IconButton label={`Edit ${supplier.name}`} onPress={() => router.push(`/suppliers/${supplier.id}/edit`)} icon={<Edit3 size={16} color={theme.brand} />} style={styles.rowActionButton} /><IconButton label={`Delete ${supplier.name}`} onPress={onDelete} icon={<Trash2 size={16} color={theme.danger} />} style={styles.rowActionButton} /></View>
  </Pressable>;
}

type SupplierForm = { name: string; contactPerson: string; email: string; phone: string; address: string; notes: string };
const emptySupplier: SupplierForm = { name: '', contactPerson: '', email: '', phone: '', address: '', notes: '' };

export function SupplierEditorScreen({ supplierId }: { supplierId?: string }) {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const [form, setForm] = useState<SupplierForm>(emptySupplier);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data: supplier, loading } = useResource(() => supplierId ? api.suppliers.getById(supplierId).then((result) => result.supplier) : Promise.resolve(null), [currentShop?.id, supplierId]);
  useEffect(() => { if (supplier) setForm({ name: supplier.name, contactPerson: supplier.contactPerson || '', email: supplier.email || '', phone: supplier.phone || '', address: supplier.address || '', notes: supplier.notes || '' }); }, [supplier]);
  const update = (key: keyof SupplierForm) => (value: string) => setForm((current) => ({ ...current, [key]: value }));
  const save = async () => { if (!form.name.trim()) return setError('Supplier name is required.'); setSaving(true); setError(null); const payload = { name: form.name.trim(), contactPerson: form.contactPerson.trim() || undefined, email: form.email.trim() || undefined, phone: form.phone.trim() || undefined, address: form.address.trim() || undefined, notes: form.notes.trim() || undefined }; try { if (supplierId) await api.suppliers.update(supplierId, payload); else await api.suppliers.create(payload); router.replace(supplierId ? `/suppliers/${supplierId}` : '/suppliers'); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save supplier.'); } finally { setSaving(false); } };
  const remove = () => confirm('Delete supplier?', `${form.name || 'This supplier'} will be removed. Products linked to it keep their inventory records.`, () => { if (supplierId) void api.suppliers.remove(supplierId).then(() => router.replace('/suppliers')).catch((cause) => setError(cause instanceof Error ? cause.message : 'Unable to delete supplier.')); }, true);
  if (loading && supplierId && !supplier) return <Screen><LoadingState label="Opening supplier…" /></Screen>;
  return <Screen><PageHeader title={supplierId ? 'Edit supplier' : 'Add supplier'} description="Supplier data is shared with inventory and purchasing." back onBack={() => router.back()} action={supplierId ? <IconButton label="Delete supplier" onPress={remove} icon={<Trash2 size={18} color={theme.danger} />} /> : undefined} /><Card style={{ gap: 14 }}><Input label="Business name" value={form.name} onChangeText={update('name')} placeholder="Supplier name" /><Input label="Contact person" value={form.contactPerson} onChangeText={update('contactPerson')} placeholder="Primary contact" /><View style={styles.two}><Input containerStyle={{ flex: 1, minWidth: 0 }} label="Phone" value={form.phone} onChangeText={update('phone')} keyboardType="phone-pad" placeholder="080…" /><Input containerStyle={{ flex: 1, minWidth: 0 }} label="Email" value={form.email} onChangeText={update('email')} autoCapitalize="none" keyboardType="email-address" placeholder="email@example.com" /></View><Input label="Address" value={form.address} onChangeText={update('address')} placeholder="Business address" /><Input label="Notes" value={form.notes} onChangeText={update('notes')} placeholder="Private supplier notes" multiline style={styles.textarea} />{error ? <AppText style={[type.caption, { color: theme.danger }]}>{error}</AppText> : null}<Button label={supplierId ? 'Save changes' : 'Create supplier'} loading={saving} onPress={() => void save()} /></Card></Screen>;
}

export function SupplierDetailScreen({ supplierId }: { supplierId: string }) {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const { data: supplier, loading, error, refresh } = useResource(() => api.suppliers.getById(supplierId).then((result) => result.supplier), [currentShop?.id, supplierId]);
  const remove = () => confirm('Delete supplier?', `${supplier?.name || 'This supplier'} will be removed. Products linked to it keep their inventory records.`, () => { if (supplier) void api.suppliers.remove(supplier.id).then(() => router.replace('/suppliers')); }, true);
  if (loading && !supplier) return <Screen><LoadingState label="Loading supplier…" /></Screen>;
  if (error && !supplier) return <Screen><ErrorState message={error} onRetry={() => void refresh()} /></Screen>;
  if (!supplier) return <Screen><EmptyState title="Supplier not found" description="This supplier may no longer be available in the active shop." /></Screen>;
  return <Screen><PageHeader title={supplier.name} description="Supplier details" back onBack={() => router.back()} action={<View style={styles.headerActions}><IconButton label="Edit supplier" onPress={() => router.push(`/suppliers/${supplier.id}/edit`)} icon={<Edit3 size={17} color={theme.brand} />} /><IconButton label="Delete supplier" onPress={remove} icon={<Trash2 size={17} color={theme.danger} />} /></View>} /><Card style={{ gap: 14 }}><View style={styles.profileTop}><View style={[styles.largeAvatar, { backgroundColor: theme.brandSoft }]}><Building2 size={28} color={theme.brand} /></View><View style={{ flex: 1, minWidth: 0, gap: 3 }}><AppText style={[type.heading, { color: theme.text }]} numberOfLines={1}>{supplier.name}</AppText>{supplier.contactPerson ? <AppText style={[type.caption, { color: theme.textMuted }]}>{supplier.contactPerson}</AppText> : null}<AppText style={[type.caption, { color: theme.textSubtle }]}>{supplier.lastOrder ? `Last order ${formatDate(supplier.lastOrder)}` : 'No orders recorded'}</AppText></View></View><View style={styles.detailMetrics}><MetricCard label="Products supplied" value={String(supplier._count?.products || 0)} style={styles.thirdMetric} /><MetricCard label="Total orders" value={String(supplier.totalOrders || 0)} tone="success" style={styles.thirdMetric} /><MetricCard label="Total spent" value={formatCurrency(supplier.totalSpent)} tone="warning" style={styles.thirdMetric} /></View></Card><SectionHeading title="Contact information" /><Card style={{ paddingVertical: 2 }}>{supplier.contactPerson ? <ListRow title="Contact person" subtitle={supplier.contactPerson} icon={<Users size={18} color={theme.brand} />} /> : null}{supplier.phone ? <ListRow title="Phone" subtitle={supplier.phone} onPress={() => safeOpen(`tel:${supplier.phone}`)} icon={<Phone size={18} color={theme.brand} />} /> : null}{supplier.email ? <ListRow title="Email" subtitle={supplier.email} onPress={() => safeOpen(`mailto:${supplier.email}`)} icon={<Mail size={18} color={theme.brand} />} /> : null}{supplier.phone ? <ListRow title="Restock via WhatsApp" subtitle="Start a supplier conversation" onPress={() => safeOpen(whatsappUrl(supplier.phone!, `Hello ${supplier.name}, this is ${currentShop?.name || 'your SupaShop store'}. We would like to discuss a restock.`))} icon={<MessageCircle size={18} color={theme.success} />} /> : null}<ListRow title="Address" subtitle={text(supplier.address)} icon={<MapPin size={18} color={theme.brand} />} last={!supplier.notes} />{supplier.notes ? <ListRow title="Notes" subtitle={supplier.notes} icon={<Edit3 size={18} color={theme.brand} />} last /> : null}</Card><SectionHeading title="Additional information" /><Card style={{ paddingVertical: 2 }}><ListRow title="Last order" subtitle={supplier.lastOrder ? formatDate(supplier.lastOrder, { dateStyle: 'long' }) : 'Never'} icon={<Tag size={18} color={theme.brand} />} /><ListRow title="Added on" subtitle={formatDate(supplier.createdAt, { dateStyle: 'long' })} icon={<Building2 size={18} color={theme.brand} />} last /></Card></Screen>;
}

const styles = StyleSheet.create({
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  detailMetrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  halfMetric: { flexBasis: '47%' },
  thirdMetric: { flexBasis: '30%' },
  filters: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  search: { flex: 1, minWidth: 0 },
  recordRow: { minHeight: 86, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 10 },
  avatar: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  largeAvatar: { width: 62, height: 62, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowMeta: { gap: 2 },
  rowActions: { gap: 5 },
  rowActionButton: { width: 32, height: 32, borderRadius: 9 },
  two: { flexDirection: 'row', gap: 10 },
  textarea: { minHeight: 86, textAlignVertical: 'top' },
  profileTop: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  headerActions: { flexDirection: 'row', gap: 7 },
  sheet: { position: 'absolute', bottom: 0, left: 0, right: 0, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingBottom: 30, gap: 12 },
  modalHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
