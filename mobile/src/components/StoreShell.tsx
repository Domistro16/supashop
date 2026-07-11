import { ReactNode, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { LogIn, Moon, Package, ShoppingCart, Store, Sun, User, X } from 'lucide-react-native';
import { useTheme } from '@/providers/ThemeProvider';
import { useStorefront } from '@/providers/StorefrontProvider';
import { getWebAssetUrl } from '@/lib/config';
import { AppText, IconButton } from '@/components/ui';
import { radius, space, type } from '@/theme/tokens';

export function StoreShell({ children }: { children: ReactNode }) {
  const { theme, toggle } = useTheme();
  const { shopName, cartCount, customer } = useStorefront();
  const [menuOpen, setMenuOpen] = useState(false);
  const base = `/store/${encodeURIComponent(shopName)}`;
  const visit = (path: string) => { setMenuOpen(false); router.push(path); };
  return <View style={[styles.root, { backgroundColor: theme.background }]}><View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}><Pressable onPress={() => router.push(base)} style={styles.brand}><View style={[styles.logo, { backgroundColor: theme.brand }]}><Image source={{ uri: getWebAssetUrl('/logo.png') }} style={styles.logoImage} /></View><View style={{ maxWidth: 146 }}><AppText style={[type.bodyMedium, { color: theme.text }]} numberOfLines={1}>{shopName.replace(/-/g, ' ')}</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>Online store</AppText></View></Pressable><View style={styles.actions}><IconButton label="Toggle theme" onPress={() => void toggle()} icon={theme.dark ? <Sun size={18} color={theme.text} /> : <Moon size={18} color={theme.text} />} /><Pressable accessibilityLabel="View cart" accessibilityRole="button" onPress={() => router.push(`${base}/cart`)} style={[styles.cart, { backgroundColor: theme.brandSoft }]}><ShoppingCart size={20} color={theme.brand} />{cartCount ? <View style={[styles.cartCount, { backgroundColor: theme.brand }]}><AppText style={[type.caption, { color: '#fff', fontSize: 10, lineHeight: 12 }]}>{cartCount > 9 ? '9+' : cartCount}</AppText></View> : null}</Pressable><IconButton label="Store menu" onPress={() => setMenuOpen(true)} icon={<User size={18} color={theme.text} />} /></View></View><View style={styles.content}>{children}</View><Modal transparent visible={menuOpen} animationType="fade" onRequestClose={() => setMenuOpen(false)}><Pressable style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]} onPress={() => setMenuOpen(false)} /><View style={[styles.menu, { backgroundColor: theme.surface }]}><View style={styles.menuHead}><AppText style={[type.heading, { color: theme.text }]}>Store menu</AppText><IconButton label="Close menu" onPress={() => setMenuOpen(false)} icon={<X size={19} color={theme.text} />} /></View><MenuOption icon={<Store size={18} color={theme.brand} />} label="Storefront" onPress={() => visit(base)} /><MenuOption icon={<ShoppingCart size={18} color={theme.brand} />} label={`Cart${cartCount ? ` (${cartCount})` : ''}`} onPress={() => visit(`${base}/cart`)} /><MenuOption icon={<Package size={18} color={theme.brand} />} label="My orders" onPress={() => visit(`${base}/orders`)} /><MenuOption icon={customer ? <User size={18} color={theme.brand} /> : <LogIn size={18} color={theme.brand} />} label={customer ? 'My account' : 'Sign in'} onPress={() => visit(customer ? `${base}/account` : `${base}/signin`)} /></View></Modal></View>;
}

function MenuOption({ icon, label, onPress }: { icon: ReactNode; label: string; onPress: () => void }) { const { theme } = useTheme(); return <Pressable onPress={onPress} style={({ pressed }) => [styles.menuOption, { opacity: pressed ? 0.7 : 1 }]}>{icon}<AppText style={[type.bodyMedium, { color: theme.text, flex: 1 }]}>{label}</AppText></Pressable>; }

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { minHeight: 58, borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1, minWidth: 0 },
  logo: { width: 32, height: 32, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  logoImage: { width: '76%', height: '76%', borderRadius: 6 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  cart: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  cartCount: { position: 'absolute', minWidth: 16, height: 16, borderRadius: 9, top: -3, right: -3, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  content: { flex: 1 },
  menu: { position: 'absolute', right: 12, top: 54, width: 245, borderRadius: radius.xl, padding: 12, gap: 4 },
  menuHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  menuOption: { minHeight: 45, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10 },
});
