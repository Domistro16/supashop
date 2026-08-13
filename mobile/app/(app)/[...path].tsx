import { useLocalSearchParams } from 'expo-router';
import { router } from 'expo-router';
import { DashboardScreen, CalendarScreen, NotificationsScreen, ReportsScreen } from '@/screens/dashboard';
import { CustomerDetailScreen, CustomerEditorScreen, CustomersScreen, SupplierDetailScreen, SupplierEditorScreen, SuppliersScreen } from '@/screens/crm';
import { ProductEditorScreen, ProductsScreen, SaleComposerScreen, SaleDetailScreen, SalesScreen } from '@/screens/inventory';
import { InviteStaffScreen, PurchaseOrderEditorScreen, PurchaseOrdersScreen, RoleEditorScreen, RolesScreen, StaffInvitesScreen, StaffScreen } from '@/screens/team';
import { BranchesScreen, DebtorsScreen, ExpensesScreen, LoyaltyScreen, OnboardingScreen, ProfileScreen, ShopSettingsScreen } from '@/screens/operations';
import { ReconciliationScreen } from '@/screens/reconciliation';
import { ControlsScreen } from '@/screens/controls';
import { Button, EmptyState, PageHeader, Screen } from '@/components/ui';

function partsOf(value: string | string[] | undefined) {
  return Array.isArray(value) ? value : value ? [value] : [];
}

export default function AdminRouteRenderer() {
  const { path } = useLocalSearchParams<{ path?: string | string[] }>();
  const parts = partsOf(path);
  const [first, second, third] = parts;

  if (first === 'dashboard') {
    if (second === 'loyalty') return <LoyaltyScreen />;
    if (second === 'debtors') return <DebtorsScreen />;
    if (second === 'expenses') return <ExpensesScreen />;
    if (second === 'branches') return <BranchesScreen />;
    if (second === 'shop-settings') return <ShopSettingsScreen />;
    return <DashboardScreen />;
  }
  if (first === 'products') return second === 'add' ? <ProductEditorScreen /> : second ? <ProductEditorScreen productId={second} /> : <ProductsScreen />;
  if (first === 'sales') return second === 'new' ? <SaleComposerScreen /> : second ? <SaleDetailScreen saleId={second} /> : <SalesScreen />;
  if (first === 'customers') {
    if (!second) return <CustomersScreen />;
    if (second === 'new') return <CustomerEditorScreen />;
    return third === 'edit' ? <CustomerEditorScreen customerId={second} /> : <CustomerDetailScreen customerId={second} />;
  }
  if (first === 'suppliers') {
    if (!second) return <SuppliersScreen />;
    if (second === 'new') return <SupplierEditorScreen />;
    return third === 'edit' ? <SupplierEditorScreen supplierId={second} /> : <SupplierDetailScreen supplierId={second} />;
  }
  if (first === 'purchase-orders') return second === 'new' ? <PurchaseOrderEditorScreen /> : second ? <PurchaseOrderEditorScreen orderId={second} /> : <PurchaseOrdersScreen />;
  if (first === 'staff') return second === 'add' ? <InviteStaffScreen /> : second === 'invites' ? <StaffInvitesScreen /> : <StaffScreen />;
  if (first === 'roles') return second ? <RoleEditorScreen roleId={second === 'new' ? undefined : second} /> : <RolesScreen />;
  if (first === 'reports' && second === 'sales') return <ReportsScreen />;
  if (first === 'reconciliation') return <ReconciliationScreen />;
  if (first === 'stock-controls') return <ControlsScreen />;
  if (first === 'calendar') return <CalendarScreen />;
  if (first === 'profile') return <ProfileScreen />;
  if (first === 'onboarding') return <OnboardingScreen />;
  if (first === 'notifications') return <NotificationsScreen />;
  return <Screen><PageHeader title="Screen not found" description="This mobile route is not available." back onBack={() => router.back()} /><EmptyState title="Nothing here yet" description="Use the menu to return to a SupaShop workspace." action={<Button label="Open dashboard" onPress={() => router.replace('/dashboard')} />} /></Screen>;
}
