import { ReactNode, useMemo, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { usePathname, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Award,
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  LayoutDashboard,
  Menu,
  Moon,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  Store,
  Sun,
  Truck,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { AppText, IconButton, OptionSheet } from '@/components/ui';
import { font, radius, space, type } from '@/theme/tokens';

type NavItem = { label: string; path: string; Icon: LucideIcon };

const navItems: NavItem[] = [
  { label: 'Dashboard', path: '/dashboard', Icon: LayoutDashboard },
  { label: 'Products', path: '/products', Icon: Package },
  { label: 'Sales', path: '/sales', Icon: Receipt },
  { label: 'Reports', path: '/reports/sales', Icon: BarChart3 },
  { label: 'Reconciliation', path: '/reconciliation', Icon: ClipboardCheck },
  { label: 'Calendar', path: '/calendar', Icon: CalendarDays },
  { label: 'Staff', path: '/staff', Icon: Users },
  { label: 'Customers', path: '/customers', Icon: Users },
  { label: 'Loyalty', path: '/dashboard/loyalty', Icon: Award },
  { label: 'Debtors', path: '/dashboard/debtors', Icon: Wallet },
  { label: 'Expenses', path: '/dashboard/expenses', Icon: CreditCard },
  { label: 'Branches', path: '/dashboard/branches', Icon: Building2 },
  { label: 'Suppliers', path: '/suppliers', Icon: Truck },
  { label: 'Purchase orders', path: '/purchase-orders', Icon: ClipboardCheck },
  { label: 'Returns & stock control', path: '/stock-controls', Icon: Package },
  { label: 'Roles & permissions', path: '/roles', Icon: ShieldCheck },
  { label: 'Online store', path: '/dashboard/shop-settings', Icon: Store },
  { label: 'Profile', path: '/profile', Icon: Settings },
];

function routeIsActive(pathname: string, path: string) {
  if (path === '/dashboard') return pathname === '/dashboard';
  return pathname === path || pathname.startsWith(`${path}/`);
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { theme, toggle } = useTheme();
  const { currentShop, session, selectShop } = useAuth();
  const insets = useSafeAreaInsets();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const active = useMemo(() => navItems.find((item) => routeIsActive(pathname, item.path)), [pathname]);

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border, paddingTop: insets.top + space.sm }]}>
        <View style={styles.headerLeading}>
          <IconButton label="Open navigation" onPress={() => setDrawerOpen(true)} icon={<Menu size={21} color={theme.text} />} />
          <Pressable accessibilityRole="button" onPress={() => setShopOpen(true)} style={({ pressed }) => [styles.shopButton, { borderColor: theme.border, backgroundColor: theme.surfaceMuted, opacity: pressed ? 0.74 : 1 }]}>
            <View style={[styles.shopLogo, { backgroundColor: '#fff' }]}><Image source={require('../../assets/supashop-logo.png')} style={styles.logoImage} /></View>
            <View style={{ maxWidth: 154 }}><AppText style={[type.label, { color: theme.textSubtle }]} numberOfLines={1}>ACTIVE SHOP</AppText><AppText style={[type.bodyMedium, { color: theme.text }]} numberOfLines={1}>{currentShop?.name || 'Choose a shop'}</AppText></View>
            <ChevronRight color={theme.textSubtle} size={16} style={{ transform: [{ rotate: '90deg' }] }} />
          </Pressable>
        </View>
        <View style={styles.headerActions}>
          <IconButton label="Toggle theme" onPress={() => void toggle()} icon={theme.dark ? <Sun size={19} color={theme.text} /> : <Moon size={19} color={theme.text} />} />
          <IconButton label="Notifications" onPress={() => router.push('/notifications')} icon={<Bell size={19} color={theme.text} />} />
        </View>
      </View>
      <View style={styles.content}>{children}</View>

      <OptionSheet
        visible={shopOpen}
        title="Switch shop"
        value={currentShop?.id}
        onClose={() => setShopOpen(false)}
        onSelect={(id) => void selectShop(id)}
        options={(session?.shops || []).map((shop) => ({ label: shop.name, value: shop.id, description: shop.role }))}
      />

      <Modal transparent visible={drawerOpen} animationType="fade" onRequestClose={() => setDrawerOpen(false)}>
        <View style={StyleSheet.absoluteFill}>
          <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]} onPress={() => setDrawerOpen(false)} />
          <View style={[styles.drawer, { backgroundColor: theme.surface, borderRightColor: theme.border }]}>
            <View style={[styles.drawerTop, { borderBottomColor: theme.border, paddingTop: insets.top + 14 }]}>
              <View style={styles.brandMark}><View style={[styles.brandLogo, { backgroundColor: '#fff' }]}><Image source={require('../../assets/supashop-logo.png')} style={styles.logoImage} /></View><AppText style={[type.heading, { color: theme.text }]}>SupaShop</AppText></View>
              <IconButton label="Close navigation" onPress={() => setDrawerOpen(false)} icon={<X size={20} color={theme.text} />} />
            </View>
            <ScrollView contentContainerStyle={styles.drawerScroll} showsVerticalScrollIndicator={false}>
              <AppText style={[type.label, { color: theme.textSubtle, paddingHorizontal: 12, marginBottom: 4 }]}>MENU</AppText>
              {navItems.map(({ label, path, Icon }) => {
                const selected = routeIsActive(pathname, path);
                return <Pressable key={path} accessibilityRole="button" onPress={() => { setDrawerOpen(false); router.push(path); }} style={({ pressed }) => [styles.navItem, { backgroundColor: selected ? theme.brandSoft : 'transparent', opacity: pressed ? 0.7 : 1 }]}><Icon size={20} color={selected ? theme.brand : theme.textSubtle} /><AppText style={[type.bodyMedium, { color: selected ? theme.brand : theme.text, flex: 1 }]}>{label}</AppText>{selected ? <View style={[styles.activeDot, { backgroundColor: theme.brand }]} /> : null}</Pressable>;
              })}
            </ScrollView>
            <Pressable onPress={() => { setDrawerOpen(false); router.push('/profile'); }} style={[styles.account, { borderTopColor: theme.border }]}>
              <View style={[styles.avatar, { backgroundColor: theme.brandSoft }]}><AppText style={[type.bodyMedium, { color: theme.brand }]}>{session?.user.name?.slice(0, 1).toUpperCase() || 'S'}</AppText></View>
              <View style={{ flex: 1 }}><AppText style={[type.bodyMedium, { color: theme.text }]} numberOfLines={1}>{session?.user.name || 'SupaShop user'}</AppText><AppText style={[type.caption, { color: theme.textMuted }]} numberOfLines={1}>{session?.user.email || ''}</AppText></View>
              <ChevronRight size={18} color={theme.textSubtle} />
            </Pressable>
          </View>
        </View>
      </Modal>
      {active ? <View pointerEvents="none" style={[styles.routeLabel, { backgroundColor: theme.surface, borderColor: theme.border, bottom: Math.max(12, insets.bottom + 8) }]}><AppText style={[type.caption, { color: theme.textSubtle }]}>{active.label}</AppText></View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { minHeight: 62, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.md, paddingBottom: space.sm, gap: 8 },
  headerLeading: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 },
  headerActions: { flexDirection: 'row', gap: 8 },
  shopButton: { minHeight: 40, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  shopLogo: { height: 26, width: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  logoImage: { width: '100%', height: '100%', borderRadius: 6 },
  content: { flex: 1 },
  drawer: { width: '83%', maxWidth: 320, height: '100%', borderRightWidth: StyleSheet.hairlineWidth },
  drawerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  brandMark: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandLogo: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  drawerScroll: { paddingVertical: 16, gap: 2 },
  navItem: { minHeight: 46, marginHorizontal: 10, borderRadius: radius.md, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  activeDot: { width: 5, height: 5, borderRadius: 99 },
  account: { padding: 16, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  routeLabel: { position: 'absolute', bottom: 12, right: 12, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, opacity: 0.9 },
});
