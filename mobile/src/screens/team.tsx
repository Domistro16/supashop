import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Check, ChevronDown, ClipboardList, Mail, Pencil, Plus, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react-native';
import { api, formatCurrency, formatDate, Permission, PurchaseOrder, Role, StaffMember } from '@/lib/api';
import { useResource } from '@/hooks/useResource';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { AppText, Button, Card, EmptyState, ErrorState, IconButton, Input, ListRow, LoadingState, OptionSheet, PageHeader, Screen, SearchField, SectionHeading, StatusBadge, confirm } from '@/components/ui';
import { radius, space, type } from '@/theme/tokens';

export function StaffScreen() {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const [search, setSearch] = useState('');
  const [roleTarget, setRoleTarget] = useState<StaffMember | null>(null);
  const { data, loading, error, refresh, setData } = useResource(async () => {
    const [staff, roles] = await Promise.all([api.staff.getAll(), api.roles.getAll()]);
    return { staff, roles };
  }, [currentShop?.id]);
  const rows = useMemo(() => (data?.staff || []).filter((staff) => [staff.name, staff.email, staff.role].some((value) => value.toLowerCase().includes(search.toLowerCase()))), [data?.staff, search]);
  const updateRole = async (roleId: string) => { if (!roleTarget) return; try { await api.staff.updateRole(roleTarget.id, roleId); setData((current) => current ? { ...current, staff: current.staff.map((member) => member.id === roleTarget.id ? { ...member, roleId, role: current.roles.find((role) => role.id === roleId)?.name || member.role } : member) } : current); } catch (cause) { AlertMessage(cause); } };
  const remove = (staff: StaffMember) => confirm('Remove staff member?', `${staff.name} will lose access to this shop.`, () => { void api.staff.remove(staff.id).then(() => void refresh()).catch(AlertMessage); }, true);
  if (loading && !data) return <Screen><LoadingState label="Loading your team…" /></Screen>;
  if (error && !data) return <Screen><ErrorState message={error} onRetry={() => void refresh()} /></Screen>;
  return <Screen refreshControl={<RefreshControl refreshing={false} onRefresh={() => void refresh()} tintColor={theme.brand} />}><PageHeader title="Staff" description={`${data?.staff.length || 0} active team members`} action={<Button label="Invite" small icon={<UserPlus size={16} color="#fff" />} onPress={() => router.push('/staff/add')} />} /><View style={styles.toolbar}><SearchField value={search} onChangeText={setSearch} placeholder="Search staff" style={styles.search} /><Button label="Invites" small variant="secondary" onPress={() => router.push('/staff/invites')} /></View><Card style={{ paddingVertical: 2 }}>{rows.length === 0 ? <EmptyState title={search ? 'No matching staff' : 'No staff yet'} description={search ? 'Try another team member name or role.' : 'Invite a colleague to give them access to this shop.'} action={!search ? <Button label="Invite staff" small onPress={() => router.push('/staff/add')} /> : undefined} /> : rows.map((staff, index) => <View key={staff.id} style={[styles.staffRow, index !== rows.length - 1 && { borderBottomColor: theme.divider, borderBottomWidth: StyleSheet.hairlineWidth }]}><View style={[styles.avatar, { backgroundColor: theme.brandSoft }]}><AppText style={[type.bodyMedium, { color: theme.brand }]}>{staff.name.slice(0, 1).toUpperCase()}</AppText></View><View style={{ flex: 1, minWidth: 0 }}><AppText style={[type.bodyMedium, { color: theme.text }]} numberOfLines={1}>{staff.name}</AppText><AppText style={[type.caption, { color: theme.textMuted }]} numberOfLines={1}>{staff.email}</AppText></View><Pressable onPress={() => setRoleTarget(staff)} style={[styles.roleButton, { backgroundColor: theme.surfaceMuted }]}><AppText style={[type.label, { color: theme.text }]}>{staff.role}</AppText><ChevronDown size={14} color={theme.textSubtle} /></Pressable><IconButton label={`Remove ${staff.name}`} onPress={() => remove(staff)} icon={<Trash2 size={17} color={theme.danger} />} style={{ width: 34, height: 34 }} /></View>)}</Card><OptionSheet visible={Boolean(roleTarget)} title={`Change ${roleTarget?.name || 'staff'} role`} value={roleTarget?.roleId} onClose={() => setRoleTarget(null)} onSelect={(roleId) => void updateRole(roleId)} options={(data?.roles || []).map((role) => ({ label: role.name, value: role.id, description: role.description || undefined }))} /></Screen>;
}

export function InviteStaffScreen() {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const [email, setEmail] = useState('');
  const [roleId, setRoleId] = useState('');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ message: string; tempPassword: string | null; isNewUser: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { data: roles, loading } = useResource(() => api.roles.getAll(), [currentShop?.id]);
  const selected = roles?.find((role) => role.id === roleId);
  const invite = async () => { if (!email.trim() || !roleId) return setError('Enter an email and choose a role.'); setSaving(true); setError(null); try { const response = await api.staff.invite(email.trim(), roleId); setResult(response); setEmail(''); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to send invite.'); } finally { setSaving(false); } };
  if (loading && !roles) return <Screen><LoadingState label="Loading roles…" /></Screen>;
  return <Screen><PageHeader title="Invite staff" description="Add an existing user or create a staff account for this shop." back onBack={() => router.back()} /><Card style={{ gap: 14 }}><Input label="Staff email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="team@example.com" /><Pressable onPress={() => setOpen(true)} style={[styles.select, { borderColor: theme.border, backgroundColor: theme.surface }]}><View><AppText style={[type.bodyMedium, { color: theme.text }]}>Role</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>{selected?.name || 'Choose staff role'}</AppText></View><ChevronDown size={18} color={theme.textSubtle} /></Pressable>{error ? <AppText style={[type.caption, { color: theme.danger }]}>{error}</AppText> : null}<Button label="Send invite" loading={saving} onPress={() => void invite()} /></Card>{result ? <Card style={{ gap: 8, backgroundColor: theme.successSoft, borderColor: 'transparent' }}><AppText style={[type.bodyMedium, { color: theme.success }]}>{result.message}</AppText>{result.tempPassword ? <AppText style={{ color: theme.text }}>Temporary password: <AppText style={[type.bodyMedium, { color: theme.text }]}>{result.tempPassword}</AppText></AppText> : null}<AppText style={[type.caption, { color: theme.textMuted }]}>{result.isNewUser ? 'Share the temporary password securely with the new staff member.' : 'This user already has an account and now has access to this shop.'}</AppText></Card> : null}<OptionSheet visible={open} title="Choose role" value={roleId} onClose={() => setOpen(false)} onSelect={setRoleId} options={(roles || []).map((role) => ({ label: role.name, value: role.id, description: role.description || undefined }))} /></Screen>;
}

export function StaffInvitesScreen() {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const { data: invites, loading, error, refresh } = useResource(() => api.staff.getInvites(), [currentShop?.id]);
  if (loading && !invites) return <Screen><LoadingState label="Loading staff invites…" /></Screen>;
  if (error && !invites) return <Screen><ErrorState message={error} onRetry={() => void refresh()} /></Screen>;
  return <Screen refreshControl={<RefreshControl refreshing={false} onRefresh={() => void refresh()} tintColor={theme.brand} />}><PageHeader title="Sent invites" description="Invitations and recently assigned staff access." back onBack={() => router.back()} action={<Button label="Invite" small onPress={() => router.push('/staff/add')} />} /><Card style={{ paddingVertical: 2 }}>{(invites || []).length === 0 ? <EmptyState title="No invitations" description="Invite a staff member to give them a role in this shop." /> : (invites || []).map((invite, index, rows) => <ListRow key={invite.id} title={invite.name || invite.email} subtitle={`${invite.email} · ${invite.role}`} last={index === rows.length - 1} icon={<Mail size={18} color={theme.brand} />} right={<StatusBadge status={invite.accepted ? 'accepted' : 'pending'} />} />)}</Card></Screen>;
}

export function RolesScreen() {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const { data, loading, error, refresh } = useResource(async () => {
    const [roles, permissions] = await Promise.all([api.roles.getAll(), api.roles.permissions()]);
    return { roles, permissions: permissions.all };
  }, [currentShop?.id]);
  if (loading && !data) return <Screen><LoadingState label="Loading roles and permissions…" /></Screen>;
  if (error && !data) return <Screen><ErrorState message={error} onRetry={() => void refresh()} /></Screen>;
  return <Screen refreshControl={<RefreshControl refreshing={false} onRefresh={() => void refresh()} tintColor={theme.brand} />}><PageHeader title="Roles & permissions" description="Control exactly what each staff role can do." action={<Button label="Create role" small icon={<Plus size={16} color="#fff" />} onPress={() => router.push('/roles/new')} />} /><View style={{ gap: 10 }}>{(data?.roles || []).map((role) => <Card key={role.id} onPress={() => router.push(`/roles/${role.id}`)} style={styles.roleCard}><View style={[styles.roleIcon, { backgroundColor: role.isSystem ? theme.surfaceMuted : theme.brandSoft }]}><ShieldCheck size={21} color={role.isSystem ? theme.textSubtle : theme.brand} /></View><View style={{ flex: 1 }}><View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><AppText style={[type.subheading, { color: theme.text }]}>{role.name}</AppText>{role.isSystem ? <StatusBadge status="system" /> : null}</View><AppText style={[type.caption, { color: theme.textMuted, marginTop: 3 }]}>{role.description || `${role.permissions.length} permissions`}</AppText></View><View style={{ alignItems: 'flex-end' }}><AppText style={[type.bodyMedium, { color: theme.text }]}>{role.staffCount || 0}</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>staff</AppText></View></Card>)}</View>{(data?.roles || []).length === 0 ? <EmptyState title="No roles available" description="Create roles after the shop has been configured." /> : null}</Screen>;
}

export function RoleEditorScreen({ roleId }: { roleId?: string }) {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data, loading } = useResource(async () => {
    const [roles, permissions] = await Promise.all([api.roles.getAll(), api.roles.permissions()]);
    return { role: roleId ? roles.find((role) => role.id === roleId) || null : null, permissions: permissions.all };
  }, [currentShop?.id, roleId]);
  const role = data?.role || null;
  // Data arrives asynchronously; seed the controlled fields once for edits.
  useEffect(() => {
    if (role) {
      setName(role.name);
      setDescription(role.description || '');
      setSelected(role.permissions.map((permission) => permission.id));
    }
  }, [role?.id]);
  const toggle = (id: string) => setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  const save = async () => { if (!name.trim()) return setError('Role name is required.'); setSaving(true); setError(null); try { if (roleId) await api.roles.update(roleId, { name: name.trim(), description: description.trim() || undefined, permissionIds: selected }); else await api.roles.create({ name: name.trim(), description: description.trim() || undefined, permissionIds: selected }); router.replace('/roles'); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save role.'); } finally { setSaving(false); } };
  const remove = () => confirm('Delete role?', `${role?.name || 'This role'} will be removed. Assign affected staff to another role first.`, () => { if (roleId) void api.roles.remove(roleId).then(() => router.replace('/roles')).catch((cause) => setError(cause instanceof Error ? cause.message : 'Unable to remove role.')); }, true);
  if (loading && roleId && !role) return <Screen><LoadingState label="Opening role…" /></Screen>;
  const grouped = groupPermissions(data?.permissions || []);
  return <Screen><PageHeader title={roleId ? 'Edit role' : 'Create role'} description="Choose permissions that staff with this role can use." back onBack={() => router.back()} action={roleId && !role?.isSystem ? <IconButton label="Delete role" onPress={remove} icon={<Trash2 size={18} color={theme.danger} />} /> : undefined} /><Card style={{ gap: 14 }}><Input label="Role name" value={name} onChangeText={setName} placeholder="e.g. Store manager" editable={!role?.isSystem} /><Input label="Description" value={description} onChangeText={setDescription} placeholder="What can this role do?" editable={!role?.isSystem} />{error ? <AppText style={[type.caption, { color: theme.danger }]}>{error}</AppText> : null}</Card><SectionHeading title={`Permissions (${selected.length})`} /><View style={{ gap: 12 }}>{Object.entries(grouped).map(([category, permissions]) => <Card key={category} style={{ gap: 5 }}><AppText style={[type.bodyMedium, { color: theme.text, textTransform: 'capitalize', marginBottom: 4 }]}>{category}</AppText>{permissions.map((permission) => <Pressable key={permission.id} disabled={role?.isSystem} onPress={() => toggle(permission.id)} style={({ pressed }) => [styles.permission, { opacity: role?.isSystem ? 0.65 : pressed ? 0.7 : 1 }]}><View style={[styles.checkbox, { borderColor: selected.includes(permission.id) ? theme.brand : theme.border, backgroundColor: selected.includes(permission.id) ? theme.brand : 'transparent' }]}>{selected.includes(permission.id) ? <Check size={14} color="#fff" /> : null}</View><View style={{ flex: 1 }}><AppText style={[type.bodyMedium, { color: theme.text }]}>{permission.name}</AppText>{permission.description ? <AppText style={[type.caption, { color: theme.textMuted }]}>{permission.description}</AppText> : null}</View></Pressable>)}</Card>)}</View>{!role?.isSystem ? <Button label={roleId ? 'Save role' : 'Create role'} loading={saving} onPress={() => void save()} /> : <Card><AppText style={{ color: theme.textMuted }}>System roles are maintained by SupaShop and cannot be edited.</AppText></Card>}</Screen>;
}

export function PurchaseOrdersScreen() {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const { data: orders, loading, error, refresh } = useResource(() => api.purchaseOrders.list().then((result) => result.purchaseOrders), [currentShop?.id]);
  if (loading && !orders) return <Screen><LoadingState label="Loading purchase orders…" /></Screen>;
  if (error && !orders) return <Screen><ErrorState message={error} onRetry={() => void refresh()} /></Screen>;
  return <Screen refreshControl={<RefreshControl refreshing={false} onRefresh={() => void refresh()} tintColor={theme.brand} />}><PageHeader title="Purchase orders" description="Live orders sent to your suppliers." action={<Button label="New" small icon={<Plus size={16} color="#fff" />} onPress={() => router.push('/purchase-orders/new')} />} /><Card style={{ paddingVertical: 2 }}>{(orders || []).length === 0 ? <EmptyState title="No purchase orders" description="Create a purchase order from a real supplier and product list." action={<Button label="New purchase order" small onPress={() => router.push('/purchase-orders/new')} />} /> : (orders || []).map((order, index, rows) => <ListRow key={order.id} title={order.poNumber} subtitle={`${order.supplier?.name || 'Supplier'} · ${formatDate(order.createdAt)}`} onPress={() => router.push(`/purchase-orders/${order.id}`)} last={index === rows.length - 1} icon={<ClipboardList size={19} color={theme.brand} />} right={<View style={{ alignItems: 'flex-end', gap: 4 }}><AppText style={[type.bodyMedium, { color: theme.text }]}>{formatCurrency(order.totalAmount)}</AppText><StatusBadge status={order.status} /></View>} />)}</Card></Screen>;
}

export function PurchaseOrderEditorScreen({ orderId }: { orderId?: string }) {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const [supplierId, setSupplierId] = useState('');
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitCost, setUnitCost] = useState('');
  const [notes, setNotes] = useState('');
  const [supplierOpen, setSupplierOpen] = useState(false);
  const [productOpen, setProductOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data, loading } = useResource(async () => {
    const [suppliers, products, order] = await Promise.all([api.suppliers.getAll(), api.products.getAll(), orderId ? api.purchaseOrders.list().then((result) => result.purchaseOrders.find((candidate) => candidate.id === orderId) || null) : Promise.resolve(null)]);
    return { suppliers: suppliers.suppliers, products, order };
  }, [currentShop?.id, orderId]);
  const supplier = data?.suppliers.find((item) => item.id === supplierId);
  const product = data?.products.find((item) => item.id === productId);
  const create = async () => { if (!supplierId || !productId || Number(quantity) <= 0) return setError('Choose a supplier, product and positive quantity.'); setSaving(true); setError(null); try { await api.purchaseOrders.create({ supplierId, notes: notes.trim() || undefined, items: [{ productId, quantityOrdered: Math.floor(Number(quantity)), unitCost: unitCost ? Number(unitCost) : undefined }] }); router.replace('/purchase-orders'); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to create purchase order.'); } finally { setSaving(false); } };
  if (loading && !data) return <Screen><LoadingState label="Loading suppliers and products…" /></Screen>;
  if (orderId && data?.order) return <PurchaseOrderDetail order={data.order} />;
  return <Screen><PageHeader title="New purchase order" description="Create an order for one live product. Add further line items after creating it in the supplier workflow." back onBack={() => router.back()} /><Card style={{ gap: 14 }}><Pressable onPress={() => setSupplierOpen(true)} style={[styles.select, { borderColor: theme.border, backgroundColor: theme.surface }]}><View><AppText style={[type.bodyMedium, { color: theme.text }]}>Supplier</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>{supplier?.name || 'Choose supplier'}</AppText></View><ChevronDown size={18} color={theme.textSubtle} /></Pressable><Pressable onPress={() => setProductOpen(true)} style={[styles.select, { borderColor: theme.border, backgroundColor: theme.surface }]}><View><AppText style={[type.bodyMedium, { color: theme.text }]}>Product</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>{product?.name || 'Choose product'}</AppText></View><ChevronDown size={18} color={theme.textSubtle} /></Pressable><View style={styles.two}><Input containerStyle={{ flex: 1 }} label="Quantity" value={quantity} onChangeText={setQuantity} keyboardType="number-pad" /><Input containerStyle={{ flex: 1 }} label="Unit cost (₦)" value={unitCost} onChangeText={setUnitCost} keyboardType="decimal-pad" placeholder={product ? String(product.price) : '0'} /></View><Input label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="Order notes" multiline style={styles.textarea} />{error ? <AppText style={[type.caption, { color: theme.danger }]}>{error}</AppText> : null}<Button label="Create purchase order" loading={saving} onPress={() => void create()} /></Card><OptionSheet visible={supplierOpen} title="Choose supplier" value={supplierId} onClose={() => setSupplierOpen(false)} onSelect={setSupplierId} options={(data?.suppliers || []).map((item) => ({ label: item.name, value: item.id, description: item.phone || item.email || undefined }))} /><OptionSheet visible={productOpen} title="Choose product" value={productId} onClose={() => setProductOpen(false)} onSelect={setProductId} options={(data?.products || []).map((item) => ({ label: item.name, value: item.id, description: `${item.stock} in stock · ${formatCurrency(item.price)}` }))} /></Screen>;
}

function PurchaseOrderDetail({ order }: { order: PurchaseOrder }) {
  const { theme } = useTheme();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const perform = async (action: 'send' | 'receive' | 'cancel') => {
    setSaving(true);
    setError(null);
    try {
      if (action === 'send') await api.purchaseOrders.send(order.id);
      if (action === 'receive') await api.purchaseOrders.receive(order.id);
      if (action === 'cancel') await api.purchaseOrders.cancel(order.id);
      router.replace('/purchase-orders');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to update purchase order.');
    } finally {
      setSaving(false);
    }
  };
  return <Screen><PageHeader title={order.poNumber} description={`Created ${formatDate(order.createdAt)}`} back onBack={() => router.back()} /><Card style={{ gap: 12 }}><View style={styles.orderTop}><View><AppText style={[type.caption, { color: theme.textMuted }]}>SUPPLIER</AppText><AppText style={[type.subheading, { color: theme.text }]}>{order.supplier?.name || 'Supplier'}</AppText></View><StatusBadge status={order.status} /></View><AppText style={[type.title, { color: theme.text }]}>{formatCurrency(order.totalAmount)}</AppText>{order.notes ? <AppText style={{ color: theme.textMuted }}>{order.notes}</AppText> : null}{error ? <AppText style={[type.caption, { color: theme.danger }]}>{error}</AppText> : null}{order.status === 'draft' ? <View style={styles.orderActions}><Button label="Cancel" small variant="outline" onPress={() => void perform('cancel')} style={{ flex: 1 }} /><Button label="Send to supplier" small loading={saving} onPress={() => void perform('send')} style={{ flex: 1 }} /></View> : null}{order.status === 'sent' || order.status === 'partial' ? <View style={styles.orderActions}>{order.status === 'sent' ? <Button label="Cancel" small variant="outline" onPress={() => void perform('cancel')} style={{ flex: 1 }} /> : null}<Button label="Receive remaining stock" small loading={saving} onPress={() => void perform('receive')} style={{ flex: 1 }} /></View> : null}</Card><SectionHeading title="Items" /><Card style={{ paddingVertical: 2 }}>{(order.items || []).map((item, index, rows) => <ListRow key={item.id} title={item.product?.name || 'Product'} subtitle={`${item.quantityOrdered} ordered${item.quantityReceived ? ` · ${item.quantityReceived} received` : ''} · ${formatCurrency(item.unitCost)} each`} last={index === rows.length - 1} right={<AppText style={[type.bodyMedium, { color: theme.text }]}>{formatCurrency(Number(item.unitCost) * item.quantityOrdered)}</AppText>} />)}</Card></Screen>;
}

function groupPermissions(permissions: Permission[]) { return permissions.reduce<Record<string, Permission[]>>((groups, permission) => { const category = permission.category || 'Other'; groups[category] = [...(groups[category] || []), permission]; return groups; }, {}); }
function AlertMessage(cause: unknown) { const message = cause instanceof Error ? cause.message : 'Something went wrong.'; Alert.alert('SupaShop', message); }

const styles = StyleSheet.create({
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  search: { flex: 1, minWidth: 0 },
  staffRow: { minHeight: 68, paddingHorizontal: 4, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 9 },
  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  roleButton: { paddingHorizontal: 8, paddingVertical: 6, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: 96 },
  select: { minHeight: 56, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 13, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  roleCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  roleIcon: { width: 42, height: 42, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  permission: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 },
  checkbox: { width: 21, height: 21, borderRadius: 6, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  two: { flexDirection: 'row', gap: 10 },
  textarea: { minHeight: 82, textAlignVertical: 'top' },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  orderActions: { flexDirection: 'row', gap: 8 },
});
