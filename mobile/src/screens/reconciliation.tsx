import { useState } from 'react';
import { Alert, RefreshControl, StyleSheet, View } from 'react-native';
import { ClipboardCheck, CreditCard, Landmark, PackageSearch, RefreshCw, TriangleAlert, Wallet } from 'lucide-react-native';
import { api, DailyReconciliation, formatCurrency } from '@/lib/api';
import { useResource } from '@/hooks/useResource';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { AppText, Button, Card, EmptyState, ErrorState, Input, LoadingState, MetricCard, PageHeader, Screen, SectionHeading } from '@/components/ui';
import { radius, space, type } from '@/theme/tokens';

const todayKey = () => new Date().toISOString().slice(0, 10);

type ReconciliationRequest = {
  date: string;
  countedCash?: number;
  stockCounts: Array<{ productId: string; actualStock: number }>;
};

function flagColor(theme: ReturnType<typeof useTheme>['theme'], severity: DailyReconciliation['flags'][number]['severity']) {
  if (severity === 'danger') return theme.danger;
  if (severity === 'warning') return theme.warning;
  if (severity === 'success') return theme.success;
  return theme.brand;
}

export function ReconciliationScreen() {
  const { currentShop } = useAuth();
  const { theme } = useTheme();
  const [date, setDate] = useState(todayKey);
  const [countedCash, setCountedCash] = useState('');
  const [physicalCounts, setPhysicalCounts] = useState<Record<string, string>>({});
  const [request, setRequest] = useState<ReconciliationRequest>(() => ({ date: todayKey(), stockCounts: [] }));
  const { data, loading, refreshing, error, refresh } = useResource(
    () => api.ai.reconciliation(request),
    [currentShop?.id, request.date, request.countedCash, request.stockCounts],
  );

  const runReconciliation = () => {
    const cleanDate = date.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      Alert.alert('Check the date', 'Use the YYYY-MM-DD date format.');
      return;
    }
    const cashValue = countedCash.trim() === '' ? undefined : Number(countedCash);
    if (cashValue !== undefined && (!Number.isFinite(cashValue) || cashValue < 0)) {
      Alert.alert('Check the cash count', 'Enter a zero or positive cash amount.');
      return;
    }
    const stockCounts = Object.entries(physicalCounts).flatMap(([productId, value]) => {
      if (value.trim() === '') return [];
      const actualStock = Number(value);
      return Number.isFinite(actualStock) && actualStock >= 0 ? [{ productId, actualStock: Math.floor(actualStock) }] : [];
    });
    setRequest({ date: cleanDate, countedCash: cashValue, stockCounts });
  };

  if (loading && !data) return <Screen><LoadingState label="Preparing the live reconciliation…" /></Screen>;
  if (error && !data) return <Screen><ErrorState message={error} onRetry={() => void refresh()} /></Screen>;
  if (!data) return <Screen><EmptyState title="No reconciliation available" description="Run the reconciliation again to load your shop's live figures." /></Screen>;

  return <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={theme.brand} />}>
    <PageHeader title="Daily reconciliation" description="Verify cash, payments, expenses and physical stock using your live ledger." />
    <Card style={{ gap: 12 }}>
      <View style={styles.inputRow}><Input containerStyle={{ flex: 1, minWidth: 0 }} label="Business date" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" /><Input containerStyle={{ flex: 1, minWidth: 0 }} label="Physical cash (optional)" value={countedCash} onChangeText={setCountedCash} keyboardType="decimal-pad" placeholder="0.00" /></View>
      <Button label="Run reconciliation" small icon={<RefreshCw size={15} color="#fff" />} onPress={runReconciliation} />
      <AppText style={[type.caption, { color: theme.textMuted }]}>Nothing is changed automatically. Enter physical figures, then review every variance.</AppText>
    </Card>

    <View style={styles.metricGrid}>
      <MetricCard style={styles.halfMetric} label="Sales recorded" value={formatCurrency(data.metrics.salesTotal)} icon={<ClipboardCheck size={19} color={theme.brand} />} />
      <MetricCard style={styles.halfMetric} label="Expected cash" value={formatCurrency(data.metrics.expectedCash)} tone="success" icon={<Wallet size={19} color={theme.success} />} />
      <MetricCard style={styles.halfMetric} label="Bank received" value={formatCurrency(data.metrics.bankReceived)} tone="warning" icon={<Landmark size={19} color={theme.warning} />} />
      <MetricCard style={styles.halfMetric} label="Expenses" value={formatCurrency(data.metrics.expenseTotal)} tone="danger" icon={<CreditCard size={19} color={theme.danger} />} />
    </View>

    <Card style={[styles.summary, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}>
      <View style={styles.summaryHead}><View style={{ flex: 1, minWidth: 0 }}><AppText style={[type.subheading, { color: theme.text }]}>AI review</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>Grounded only in the figures shown below.</AppText></View><ClipboardCheck size={22} color={theme.brand} /></View>
      <AppText style={[type.body, { color: theme.text }]}>{data.aiSummary}</AppText>
      {data.actionItems.length ? <View style={styles.actionItems}>{data.actionItems.map((item, index) => <View key={`${item}-${index}`} style={styles.actionItem}><View style={[styles.actionDot, { backgroundColor: theme.brand }]} /><AppText style={[type.caption, { color: theme.text, flex: 1 }]}>{item}</AppText></View>)}</View> : null}
    </Card>

    <SectionHeading title="Review flags" />
    <Card style={{ paddingVertical: 2 }}>{data.flags.map((flag, index, flags) => <View key={`${flag.title}-${index}`} style={[styles.flag, index !== flags.length - 1 && { borderBottomColor: theme.divider, borderBottomWidth: StyleSheet.hairlineWidth }]}><TriangleAlert size={19} color={flagColor(theme, flag.severity)} /><View style={{ flex: 1, minWidth: 0, gap: 3 }}><AppText style={[type.bodyMedium, { color: flagColor(theme, flag.severity) }]}>{flag.title}</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>{flag.detail}</AppText></View></View>)}</Card>

    <SectionHeading title="Physical stock check" />
    <Card style={{ gap: 12 }}>
      <AppText style={[type.caption, { color: theme.textMuted }]}>Count these fast-moving or low-stock products, then run the reconciliation again. A shortage is never inferred until you provide a count.</AppText>
      {data.inventoryChecks.length === 0 ? <EmptyState title="No products need a count" description="This shop has no low-stock or sold products for the selected day." /> : data.inventoryChecks.map((check) => <View key={check.productId} style={[styles.stockCheck, { borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}><View style={{ flex: 1, minWidth: 0, gap: 2 }}><AppText style={[type.bodyMedium, { color: theme.text }]} numberOfLines={1}>{check.name}</AppText><AppText style={[type.caption, { color: theme.textMuted }]}>System: {check.systemStock} · Sold today: {check.todaySold}{check.variance !== undefined ? ` · Variance: ${check.variance >= 0 ? '+' : ''}${check.variance}` : ''}</AppText></View><Input containerStyle={styles.countInput} label="Actual" value={physicalCounts[check.productId] ?? (check.actualStock === undefined ? '' : String(check.actualStock))} onChangeText={(value) => setPhysicalCounts((current) => ({ ...current, [check.productId]: value }))} keyboardType="number-pad" placeholder="Count" /></View>)}</Card>

    <SectionHeading title="Important limits" />
    <Card style={{ gap: 8 }}>{data.limitations.map((limit, index) => <AppText key={`${limit}-${index}`} style={[type.caption, { color: theme.textMuted }]}>• {limit}</AppText>)}</Card>
  </Screen>;
}

const styles = StyleSheet.create({
  inputRow: { flexDirection: 'row', gap: 10 },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  halfMetric: { width: '48%', flexGrow: 1 },
  summary: { gap: 11 },
  summaryHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  actionItems: { gap: 7 },
  actionItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  actionDot: { width: 6, height: 6, borderRadius: 999, marginTop: 5 },
  flag: { flexDirection: 'row', gap: 10, paddingHorizontal: space.md, paddingVertical: 12, alignItems: 'flex-start' },
  stockCheck: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: 10, gap: 9, flexDirection: 'row', alignItems: 'flex-end' },
  countInput: { width: 78 },
});
