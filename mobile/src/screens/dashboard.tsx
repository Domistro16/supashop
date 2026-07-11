import { useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowRight, ArrowUpRight, Bell, CalendarDays, CircleAlert, Download, Package, Plus, Printer, Receipt, Share2, TrendingUp, Wallet } from 'lucide-react-native';
import { api, formatCurrency, formatDate, Product, Sale } from '@/lib/api';
import { queuedSaleCount, syncOfflineSales } from '@/lib/offlineSales';
import { useResource } from '@/hooks/useResource';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { AppText, Button, Card, EmptyState, ErrorState, Input, ListRow, LoadingState, MetricCard, PageHeader, Screen, SectionHeading, StatusBadge } from '@/components/ui';
import { radius, space, type } from '@/theme/tokens';
import { ShopAssistantWidget } from '@/screens/assistant';
import { printPdf, salesReportPdfHtml, sharePdf } from '@/lib/pdf';

type DashboardData = {
  sales: Sale[];
  products: Product[];
  stats: { revenue: number; profit: number; salesCount: number; revenueChange: number; profitChange: number; salesChange: number } | null;
  queuedSales: number;
};

function resolved<T>(result: PromiseSettledResult<T>): T | null {
  return result.status === 'fulfilled' ? result.value : null;
}

export function DashboardScreen() {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const { data, loading, error, refresh } = useResource<DashboardData>(async () => {
    const sync = await syncOfflineSales(currentShop?.id);
    const [salesResult, productsResult, statsResult] = await Promise.allSettled([
      api.sales.getAll(),
      api.products.getAll(),
      api.reports.stats(),
    ]);
    return {
      sales: resolved(salesResult) || [],
      products: resolved(productsResult) || [],
      stats: resolved(statsResult),
      queuedSales: sync.remaining || await queuedSaleCount(currentShop?.id),
    };
  }, [currentShop?.id]);

  if (loading && !data) return <Screen><LoadingState label="Loading your live shop data…" /></Screen>;
  if (error && !data) return <Screen><ErrorState message={error} onRetry={() => void refresh()} /></Screen>;

  const sales = data?.sales || [];
  const products = data?.products || [];
  const stats = data?.stats;
  const lowStock = products.filter((product) => product.stock <= 5).slice(0, 4);
  const totalRevenue = stats?.revenue ?? sales.reduce((sum, sale) => sum + Number(sale.totalAmount || 0), 0);
  const totalSales = stats?.salesCount ?? sales.length;
  const profit = stats?.profit;

  return (
    <View style={{ flex: 1 }}>
    <Screen refreshControl={<RefreshControl refreshing={false} onRefresh={() => void refresh()} tintColor={theme.brand} />}>
      <PageHeader title={`Good ${getGreeting()}, ${currentShop?.name || 'SupaShop'}`} description="Here’s how your business is moving today." action={<Button label="New sale" small icon={<Plus size={16} color="#fff" />} onPress={() => router.push('/sales/new')} />} />

      <View style={styles.metrics}>
        <MetricCard label="Total revenue" value={formatCurrency(totalRevenue)} delta={stats ? percentLabel(stats.revenueChange) : undefined} tone="brand" icon={<Wallet size={20} color={theme.brand} />} />
        <MetricCard label="Sales recorded" value={String(totalSales)} delta={stats ? percentLabel(stats.salesChange) : undefined} tone="success" icon={<Receipt size={20} color={theme.success} />} />
        <MetricCard label="Estimated profit" value={profit === undefined ? '—' : formatCurrency(profit)} delta={stats ? percentLabel(stats.profitChange) : undefined} tone="warning" icon={<TrendingUp size={20} color={theme.warning} />} />
      </View>

      <View style={styles.quickActions}>
        <QuickAction label="Add product" icon={<Package size={18} color={theme.brand} />} onPress={() => router.push('/products/add')} />
        <QuickAction label="View sales" icon={<Receipt size={18} color={theme.brand} />} onPress={() => router.push('/sales')} />
        <QuickAction label="Customers" icon={<Bell size={18} color={theme.brand} />} onPress={() => router.push('/customers')} />
        <QuickAction label="Reports" icon={<TrendingUp size={18} color={theme.brand} />} onPress={() => router.push('/reports/sales')} />
      </View>

      {data?.queuedSales ? <Card style={[styles.queueNotice, { backgroundColor: theme.warningSoft, borderColor: 'transparent' }]}><CircleAlert size={19} color={theme.warning} /><View style={{ flex: 1 }}><AppText style={[type.bodyMedium, { color: theme.warning }]}>{data.queuedSales} offline sale{data.queuedSales === 1 ? '' : 's'} waiting to sync</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>Pull down to retry safely. Each queued sale has an idempotent server sync id.</AppText></View></Card> : null}

      <View style={styles.twoColumns}>
        <View style={{ flex: 1, minWidth: 0, gap: 10 }}>
          <SectionHeading title="Recent transactions" action={<Pressable onPress={() => router.push('/sales')}><AppText style={[type.bodyMedium, { color: theme.brand }]}>See all</AppText></Pressable>} />
          <Card style={{ paddingVertical: 2 }}>
            {sales.length === 0 ? <EmptyState title="No sales yet" description="New sales will appear here as they are recorded." action={<Button label="Record sale" small onPress={() => router.push('/sales/new')} />} /> : sales.slice(0, 5).map((sale, index) => <ListRow key={sale.id} title={sale.customer?.name || sale.orderId} subtitle={`${formatDate(sale.createdAt)} · ${sale.orderId}`} onPress={() => router.push(`/sales/${sale.id}`)} last={index === Math.min(4, sales.length - 1)} right={<View style={{ alignItems: 'flex-end', gap: 4 }}><AppText style={[type.bodyMedium, { color: theme.text }]}>{formatCurrency(sale.totalAmount)}</AppText><StatusBadge status={sale.paymentStatus || sale.orderStatus || 'pending'} /></View>} />)}
          </Card>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 10 }}>
          <SectionHeading title="Low stock" action={<Pressable onPress={() => router.push('/products')}><AppText style={[type.bodyMedium, { color: theme.brand }]}>Inventory</AppText></Pressable>} />
          <Card style={{ paddingVertical: 2 }}>
            {lowStock.length === 0 ? <EmptyState title="Stock looks healthy" description="Products with 5 or fewer units appear here." /> : lowStock.map((product, index) => <ListRow key={product.id} title={product.name} subtitle={product.categoryName || 'Uncategorised'} onPress={() => router.push(`/products/${product.id}`)} last={index === lowStock.length - 1} right={<View style={[styles.stockPill, { backgroundColor: product.stock <= 0 ? theme.dangerSoft : theme.warningSoft }]}><AppText style={[type.label, { color: product.stock <= 0 ? theme.danger : theme.warning }]}>{product.stock} left</AppText></View>} />)}
          </Card>
        </View>
      </View>
    </Screen>
    <ShopAssistantWidget />
    </View>
  );
}

function QuickAction({ label, icon, onPress }: { label: string; icon: React.ReactNode; onPress: () => void }) {
  const { theme } = useTheme();
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.quick, { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.72 : 1 }]}><View style={[styles.quickIcon, { backgroundColor: theme.brandSoft }]}>{icon}</View><AppText style={[type.label, { color: theme.text, textAlign: 'center' }]}>{label}</AppText></Pressable>;
}

function getGreeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
}

function percentLabel(value: number) {
  if (!Number.isFinite(value)) return undefined;
  return `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`;
}

export function ReportsScreen() {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const [range, setRange] = useState(() => currentMonthRange());
  const { data: allSales, loading, refreshing, error, refresh } = useResource(() => api.sales.getAll(), [currentShop?.id]);
  const sales = useMemo(() => {
    const start = new Date(`${range.start}T00:00:00`);
    const end = new Date(`${range.end}T23:59:59.999`);
    if (Number.isNaN(start.valueOf()) || Number.isNaN(end.valueOf())) return [];
    return [...(allSales || [])].filter((sale) => {
      const date = new Date(sale.createdAt);
      return date >= start && date <= end;
    }).sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime());
  }, [allSales, range.end, range.start]);
  const reportStats = useMemo(() => {
    const totalRevenue = sales.reduce((sum, sale) => sum + Number(sale.totalAmount || 0), 0);
    return { totalRevenue, totalSales: sales.length, averageOrderValue: sales.length ? totalRevenue / sales.length : 0 };
  }, [sales]);
  const shareReport = async () => {
    try {
      await sharePdf({
        title: `${currentShop?.name || 'SupaShop'} sales report`,
        html: salesReportPdfHtml({ shopName: currentShop?.name || 'Supashop', shopAddress: currentShop?.address, startDate: range.start, endDate: range.end, sales }),
      });
    } catch (cause) {
      Alert.alert('Unable to export sales report PDF', cause instanceof Error ? cause.message : 'Try again.');
    }
  };
  const printReport = async () => {
    try {
      await printPdf({ html: salesReportPdfHtml({ shopName: currentShop?.name || 'Supashop', shopAddress: currentShop?.address, startDate: range.start, endDate: range.end, sales }) });
    } catch (cause) {
      Alert.alert('Unable to print sales report', cause instanceof Error ? cause.message : 'Try again.');
    }
  };
  if (loading && !allSales) return <Screen><LoadingState label="Preparing the sales report…" /></Screen>;
  if (error && !allSales) return <Screen><ErrorState message={error} onRetry={() => void refresh()} /></Screen>;

  return <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={theme.brand} />}>
    <PageHeader title="Sales report" description="Generate and export sales reports." />
    <Card style={{ gap: 12 }}>
      <View style={styles.reportDates}><Input containerStyle={{ flex: 1, minWidth: 0 }} label="Start date" value={range.start} onChangeText={(value) => setRange((current) => ({ ...current, start: value }))} placeholder="YYYY-MM-DD" /><Input containerStyle={{ flex: 1, minWidth: 0 }} label="End date" value={range.end} onChangeText={(value) => setRange((current) => ({ ...current, end: value }))} placeholder="YYYY-MM-DD" /></View>
      <View style={styles.reportActions}><Button label="Apply" small variant="outline" onPress={() => void refresh()} style={{ flex: 1 }} /><Button label="Print" small variant="outline" icon={<Printer size={15} color={theme.text} />} onPress={() => void printReport()} style={{ flex: 1 }} /><Button label="Download" small icon={<Download size={15} color="#fff" />} onPress={() => void shareReport()} style={{ flex: 1 }} /></View>
    </Card>
    <Card style={[styles.reportTitle, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}><AppText style={[type.subheading, { color: theme.text }]}>{currentShop?.name || 'SupaShop'} Sales Report</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>Reporting period: {formatDate(`${range.start}T00:00:00`)} — {formatDate(`${range.end}T23:59:59`)}</AppText></Card>
    <View style={styles.metrics}><MetricCard label="Total revenue" value={formatCurrency(reportStats.totalRevenue)} tone="brand" icon={<Wallet size={20} color={theme.brand} />} /><MetricCard label="Total sales" value={String(reportStats.totalSales)} tone="success" icon={<Receipt size={20} color={theme.success} />} /><MetricCard label="Average order value" value={formatCurrency(reportStats.averageOrderValue)} tone="warning" icon={<TrendingUp size={20} color={theme.warning} />} /></View>
    <SectionHeading title="Transactions" action={<Pressable onPress={() => void shareReport()}><View style={styles.shareLabel}><Share2 size={15} color={theme.brand} /><AppText style={[type.bodyMedium, { color: theme.brand }]}>Share</AppText></View></Pressable>} />
    <Card style={{ paddingHorizontal: 0, paddingVertical: 2 }}>{sales.length === 0 ? <EmptyState title="No sales found" description="No sales fall inside this reporting period." /> : <><View style={[styles.reportTableHeader, { borderBottomColor: theme.divider }]}><AppText style={[type.label, { color: theme.textSubtle, flex: 1.05 }]}>ORDER</AppText><AppText style={[type.label, { color: theme.textSubtle, flex: 1.1 }]}>CUSTOMER / STAFF</AppText><AppText style={[type.label, { color: theme.textSubtle, width: 88, textAlign: 'right' }]}>AMOUNT</AppText></View>{sales.map((sale, index) => <Pressable key={sale.id} onPress={() => router.push(`/sales/${sale.id}`)} style={({ pressed }) => [styles.reportTableRow, index !== sales.length - 1 && { borderBottomColor: theme.divider, borderBottomWidth: StyleSheet.hairlineWidth }, { opacity: pressed ? 0.7 : 1 }]}><View style={{ flex: 1.05, minWidth: 0 }}><AppText style={[type.bodyMedium, { color: theme.text }]} numberOfLines={1}>#{sale.orderId}</AppText><AppText style={[type.caption, { color: theme.textMuted }]} numberOfLines={1}>{formatDate(sale.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}</AppText></View><View style={{ flex: 1.1, minWidth: 0 }}><AppText style={[type.bodyMedium, { color: theme.text }]} numberOfLines={1}>{sale.customer?.name || '-'}</AppText><AppText style={[type.caption, { color: theme.textMuted }]} numberOfLines={1}>{sale.staff?.name || '-'}</AppText></View><AppText style={[type.bodyMedium, { color: theme.text, width: 88, textAlign: 'right' }]} numberOfLines={1}>{formatCurrency(sale.totalAmount)}</AppText></Pressable>)}</>}</Card>
  </Screen>;
}

function currentMonthRange() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
  return { start, end };
}

export function CalendarScreen() {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const [cursor, setCursor] = useState(() => new Date());
  const { data: sales, loading, error, refresh } = useResource(() => api.sales.getAll(), [currentShop?.id]);
  const month = cursor.toLocaleDateString('en-NG', { month: 'long', year: 'numeric' });
  const entries = useMemo(() => {
    const map = new Map<string, Sale[]>();
    (sales || []).forEach((sale) => {
      const key = new Date(sale.createdAt).toISOString().slice(0, 10);
      map.set(key, [...(map.get(key) || []), sale]);
    });
    return map;
  }, [sales]);
  const grid = useMemo(() => getMonthGrid(cursor), [cursor]);

  if (loading && !sales) return <Screen><LoadingState label="Loading transaction calendar…" /></Screen>;
  if (error && !sales) return <Screen><ErrorState message={error} onRetry={() => void refresh()} /></Screen>;
  return <Screen refreshControl={<RefreshControl refreshing={false} onRefresh={() => void refresh()} tintColor={theme.brand} />}>
    <PageHeader title="Calendar" description="Sales activity from your live transaction history." />
    <Card style={{ gap: 14 }}>
      <View style={styles.calendarHeader}><Pressable onPress={() => setCursor((value) => new Date(value.getFullYear(), value.getMonth() - 1, 1))}><AppText style={[type.bodyMedium, { color: theme.brand }]}>‹ Previous</AppText></Pressable><AppText style={[type.subheading, { color: theme.text }]}>{month}</AppText><Pressable onPress={() => setCursor((value) => new Date(value.getFullYear(), value.getMonth() + 1, 1))}><AppText style={[type.bodyMedium, { color: theme.brand }]}>Next ›</AppText></Pressable></View>
      <View style={styles.week}>{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => <AppText key={`${day}-${index}`} style={[type.label, { flex: 1, color: theme.textSubtle, textAlign: 'center' }]}>{day}</AppText>)}</View>
      <View style={styles.calendarGrid}>{grid.map((date, index) => {
        const key = date?.toISOString().slice(0, 10);
        const daySales = key ? entries.get(key) || [] : [];
        const currentMonth = date?.getMonth() === cursor.getMonth();
        const isToday = key === new Date().toISOString().slice(0, 10);
        return <View key={key || `blank-${index}`} style={[styles.day, { borderColor: theme.divider, backgroundColor: isToday ? theme.brandSoft : 'transparent', opacity: currentMonth ? 1 : 0.35 }]}>{date ? <><AppText style={[type.label, { color: isToday ? theme.brand : theme.text }]}>{date.getDate()}</AppText>{daySales.length ? <View style={[styles.saleCount, { backgroundColor: theme.brand }]}><AppText style={[type.caption, { color: '#fff', fontSize: 10, lineHeight: 12 }]}>{daySales.length}</AppText></View> : null}</> : null}</View>;
      })}</View>
    </Card>
    <SectionHeading title="This month" />
    <Card style={{ paddingVertical: 2 }}>{(sales || []).filter((sale) => new Date(sale.createdAt).getMonth() === cursor.getMonth() && new Date(sale.createdAt).getFullYear() === cursor.getFullYear()).length === 0 ? <EmptyState title="No sales this month" description="The calendar updates automatically when a sale is recorded." /> : (sales || []).filter((sale) => new Date(sale.createdAt).getMonth() === cursor.getMonth() && new Date(sale.createdAt).getFullYear() === cursor.getFullYear()).slice(0, 12).map((sale, index, items) => <ListRow key={sale.id} title={sale.customer?.name || sale.orderId} subtitle={formatDate(sale.createdAt, { dateStyle: 'full', timeStyle: 'short' })} onPress={() => router.push(`/sales/${sale.id}`)} last={index === items.length - 1} right={<AppText style={[type.bodyMedium, { color: theme.text }]}>{formatCurrency(sale.totalAmount)}</AppText>} />)}</Card>
  </Screen>;
}

export function NotificationsScreen() {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const { data, loading, error, refresh, setData } = useResource(() => api.notifications.getAll(), [currentShop?.id]);
  if (loading && !data) return <Screen><LoadingState label="Loading notifications…" /></Screen>;
  if (error && !data) return <Screen><ErrorState message={error} onRetry={() => void refresh()} /></Screen>;
  const notifications = data?.notifications || [];
  const markAll = async () => { await api.notifications.markAllRead(); await refresh(); };
  const markRead = async (id: string) => { await api.notifications.markRead(id); setData((current) => current ? { ...current, notifications: current.notifications.map((item) => item.id === id ? { ...item, isRead: true } : item), unreadCount: Math.max(0, current.unreadCount - 1) } : current); };
  return <Screen refreshControl={<RefreshControl refreshing={false} onRefresh={() => void refresh()} tintColor={theme.brand} />}>
    <PageHeader title="Notifications" description={`${data?.unreadCount || 0} unread`} action={data?.unreadCount ? <Button small variant="secondary" label="Mark all read" onPress={() => void markAll()} /> : undefined} />
    <Card style={{ paddingVertical: 2 }}>{notifications.length === 0 ? <EmptyState title="You’re all caught up" description="New shop activity and inventory alerts will show up here." /> : notifications.map((item, index) => <Pressable key={item.id} onPress={() => !item.isRead && void markRead(item.id)} style={({ pressed }) => [styles.notification, !item.isRead && { backgroundColor: theme.brandSoft }, index !== notifications.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.divider }, { opacity: pressed ? 0.75 : 1 }]}><View style={[styles.notificationIcon, { backgroundColor: item.isRead ? theme.surfaceMuted : theme.brand }]}>{item.isRead ? <Bell size={18} color={theme.textSubtle} /> : <CircleAlert size={18} color="#fff" />}</View><View style={{ flex: 1 }}><AppText style={[type.bodyMedium, { color: theme.text }]}>{item.title}</AppText><AppText style={[type.caption, { color: theme.textMuted, marginTop: 3 }]}>{item.message}</AppText><AppText style={[type.caption, { color: theme.textSubtle, marginTop: 5 }]}>{formatDate(item.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}</AppText></View></Pressable>)}</Card>
  </Screen>;
}

function getMonthGrid(cursor: Date) {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const start = new Date(cursor.getFullYear(), cursor.getMonth(), 1 - first.getDay());
  return Array.from({ length: 42 }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index));
}

const styles = StyleSheet.create({
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickActions: { flexDirection: 'row', gap: 8 },
  quick: { flex: 1, minWidth: 70, borderWidth: 1, borderRadius: radius.lg, paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center', gap: 7 },
  queueNotice: { flexDirection: 'row', gap: 9, alignItems: 'center' },
  quickIcon: { width: 34, height: 34, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  insight: { gap: 10 },
  insightTitle: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  insightIcon: { width: 34, height: 34, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  highlight: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  highlightDot: { width: 6, height: 6, borderRadius: 9, marginTop: 7 },
  twoColumns: { gap: 20 },
  stockPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill },
  barTrack: { height: 8, borderRadius: 20, overflow: 'hidden' },
  bar: { height: '100%', borderRadius: 20 },
  reportDates: { flexDirection: 'row', gap: 8 },
  reportActions: { flexDirection: 'row', gap: 7 },
  reportTitle: { gap: 4 },
  shareLabel: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  reportTableHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth },
  reportTableRow: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  calendarHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  week: { flexDirection: 'row' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: StyleSheet.hairlineWidth },
  day: { width: '14.2857%', aspectRatio: 0.92, borderRightWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, padding: 5, alignItems: 'flex-end', justifyContent: 'space-between' },
  saleCount: { minWidth: 18, height: 18, paddingHorizontal: 3, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  notification: { flexDirection: 'row', gap: 12, padding: 14 },
  notificationIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
