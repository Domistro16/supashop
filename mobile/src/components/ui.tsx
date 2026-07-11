import { ComponentProps, ReactElement, ReactNode, forwardRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControlProps,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { ChevronRight, Search, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/providers/ThemeProvider';
import { Theme, font, getStatusColors, radius, shadow, space, type } from '@/theme/tokens';

export function useThemedStyles<T>(factory: (theme: Theme) => T) {
  const { theme } = useTheme();
  return factory(theme);
}

export function AppText({ style, children, numberOfLines, ...props }: { children: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number } & Omit<ComponentProps<typeof Text>, 'style' | 'children'>) {
  const { theme } = useTheme();
  return <Text {...props} numberOfLines={numberOfLines} style={[type.body, { color: theme.text }, style]}>{children}</Text>;
}

export function Screen({ children, scroll = true, contentStyle, refreshControl, testID }: { children: ReactNode; scroll?: boolean; contentStyle?: StyleProp<ViewStyle>; refreshControl?: ReactElement<RefreshControlProps>; testID?: string }) {
  const { theme } = useTheme();
  const style = [styles.screenContent, { backgroundColor: theme.background }, contentStyle];
  if (!scroll) return <View testID={testID} style={style}>{children}</View>;
  return <ScrollView testID={testID} style={{ backgroundColor: theme.background }} contentContainerStyle={style} keyboardShouldPersistTaps="handled" refreshControl={refreshControl} showsVerticalScrollIndicator={false}>{children}</ScrollView>;
}

export function PageHeader({ title, description, action, back, onBack }: { title: string; description?: string; action?: ReactNode; back?: boolean; onBack?: () => void }) {
  const { theme } = useTheme();
  return (
    <View style={styles.pageHeader}>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {back && <IconButton label="Go back" icon={<ChevronRight size={21} color={theme.text} style={{ transform: [{ rotate: '180deg' }] }} />} onPress={onBack || (() => undefined)} />}
          <AppText style={[type.title, { color: theme.text, flexShrink: 1 }]}>{title}</AppText>
        </View>
        {description ? <AppText style={{ color: theme.textMuted }}>{description}</AppText> : null}
      </View>
      {action}
    </View>
  );
}

export function Card({ children, style, onPress, accessibilityLabel }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string }) {
  const { theme } = useTheme();
  const content = <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }, shadow.xs, style]}>{children}</View>;
  if (!onPress) return content;
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.92 : 1 })}>{content}</Pressable>;
}

export function Button({ label, onPress, variant = 'primary', icon, disabled, loading, style, small = false }: { label: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost'; icon?: ReactNode; disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle>; small?: boolean }) {
  const { theme } = useTheme();
  const options = {
    primary: { background: theme.brand, text: '#fff', border: theme.brand },
    secondary: { background: theme.brandSoft, text: theme.brand, border: 'transparent' },
    outline: { background: 'transparent', text: theme.text, border: theme.border },
    danger: { background: theme.danger, text: '#fff', border: theme.danger },
    ghost: { background: 'transparent', text: theme.textMuted, border: 'transparent' },
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: options.background, borderColor: options.border, opacity: disabled || loading ? 0.52 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={options.text} size="small" /> : icon}
      <AppText style={[type.bodyMedium, { color: options.text }]}>{label}</AppText>
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, style, danger = false }: { icon: ReactNode; onPress: () => void; label: string; style?: StyleProp<ViewStyle>; danger?: boolean }) {
  const { theme } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.iconButton, { borderColor: theme.border, backgroundColor: theme.surface, opacity: pressed ? 0.7 : 1 }, style]}>
      {icon}
    </Pressable>
  );
}

export const Input = forwardRef<TextInput, TextInputProps & { label?: string; error?: string; hint?: string; containerStyle?: StyleProp<ViewStyle> }>(function Input({ label, error, hint, containerStyle, style, ...props }, ref) {
  const { theme } = useTheme();
  return (
    <View style={[{ gap: 6 }, containerStyle]}>
      {label ? <AppText style={[type.bodyMedium, { color: theme.text }]}>{label}</AppText> : null}
      <TextInput
        ref={ref}
        {...props}
        placeholderTextColor={theme.textSubtle}
        selectionColor={theme.brand}
        style={[styles.input, type.body, { color: theme.text, borderColor: error ? theme.danger : theme.border, backgroundColor: theme.surface }, style]}
      />
      {error ? <AppText style={[type.caption, { color: theme.danger }]}>{error}</AppText> : hint ? <AppText style={[type.caption, { color: theme.textSubtle }]}>{hint}</AppText> : null}
    </View>
  );
});

export function SearchField({ value, onChangeText, placeholder = 'Search', style, onFocus, onBlur, ...props }: Omit<TextInputProps, 'style' | 'value' | 'onChangeText'> & { value: string; onChangeText: (value: string) => void; style?: StyleProp<ViewStyle> }) {
  const { theme } = useTheme();
  const [focused, setFocused] = useState(false);
  return <View style={[styles.searchField, { backgroundColor: focused ? theme.surface : theme.surfaceMuted, borderColor: focused ? theme.brand : theme.border }, style]}>
    <Search size={18} color={focused ? theme.brand : theme.textSubtle} />
    <TextInput
      {...props}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={theme.textSubtle}
      selectionColor={theme.brand}
      autoCorrect={false}
      style={[styles.searchText, type.body, { color: theme.text }]}
      onFocus={(event) => { setFocused(true); onFocus?.(event); }}
      onBlur={(event) => { setFocused(false); onBlur?.(event); }}
    />
    {value ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => onChangeText('')} style={({ pressed }) => [styles.searchClear, { backgroundColor: theme.surface, opacity: pressed ? 0.65 : 1 }]}><X size={15} color={theme.textSubtle} /></Pressable> : null}
  </View>;
}

export function StatusBadge({ status, label }: { status?: string | null; label?: string }) {
  const { theme } = useTheme();
  const color = getStatusColors(theme, status);
  return <View style={[styles.badge, { backgroundColor: color.background }]}><AppText style={[type.label, { color: color.text, textTransform: 'capitalize' }]}>{label || status || 'Unknown'}</AppText></View>;
}

export function MetricCard({ label, value, icon, delta, tone = 'brand', style }: { label: string; value: string; icon?: ReactNode; delta?: string; tone?: 'brand' | 'success' | 'warning' | 'danger'; style?: StyleProp<ViewStyle> }) {
  const { theme } = useTheme();
  const colors = {
    brand: { soft: theme.brandSoft, text: theme.brand },
    success: { soft: theme.successSoft, text: theme.success },
    warning: { soft: theme.warningSoft, text: theme.warning },
    danger: { soft: theme.dangerSoft, text: theme.danger },
  }[tone];
  return (
    <Card style={[styles.metricCard, style]}>
      <View style={styles.metricTop}>
        <View style={[styles.metricIcon, { backgroundColor: colors.soft }]}>{icon}</View>
        {delta ? <AppText style={[type.label, { color: colors.text }]}>{delta}</AppText> : null}
      </View>
      <AppText style={[type.heading, { color: theme.text, marginTop: 12 }]} numberOfLines={1}>{value}</AppText>
      <AppText style={[type.body, { color: theme.textMuted, marginTop: 3 }]}>{label}</AppText>
    </Card>
  );
}

export function ListRow({ title, subtitle, right, onPress, icon, last = false }: { title: string; subtitle?: string; right?: ReactNode; onPress?: () => void; icon?: ReactNode; last?: boolean }) {
  const { theme } = useTheme();
  const row = (
    <View style={[styles.listRow, !last && { borderBottomColor: theme.divider, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      {icon ? <View style={[styles.rowIcon, { backgroundColor: theme.brandSoft }]}>{icon}</View> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText style={[type.bodyMedium, { color: theme.text }]} numberOfLines={1}>{title}</AppText>
        {subtitle ? <AppText style={[type.caption, { color: theme.textMuted, marginTop: 2 }]} numberOfLines={1}>{subtitle}</AppText> : null}
      </View>
      {right || (onPress ? <ChevronRight color={theme.textSubtle} size={19} /> : null)}
    </View>
  );
  if (!onPress) return row;
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>{row}</Pressable>;
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  const { theme } = useTheme();
  return <View style={[styles.empty, { borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}><AppText style={[type.subheading, { color: theme.text, textAlign: 'center' }]}>{title}</AppText><AppText style={{ color: theme.textMuted, textAlign: 'center' }}>{description}</AppText>{action}</View>;
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  const { theme } = useTheme();
  return <View style={styles.loading}><ActivityIndicator color={theme.brand} /><AppText style={{ color: theme.textMuted }}>{label}</AppText></View>;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { theme } = useTheme();
  return <View style={[styles.error, { backgroundColor: theme.dangerSoft, borderColor: theme.danger }]}><AppText style={[type.bodyMedium, { color: theme.danger }]}>Unable to load this screen</AppText><AppText style={{ color: theme.textMuted }}>{message}</AppText>{onRetry ? <Button label="Try again" onPress={onRetry} variant="outline" small /> : null}</View>;
}

export function SectionHeading({ title, action }: { title: string; action?: ReactNode }) {
  const { theme } = useTheme();
  return <View style={styles.sectionHeading}><AppText style={[type.subheading, { color: theme.text }]}>{title}</AppText>{action}</View>;
}

export function Divider() {
  const { theme } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.divider }} />;
}

export function OptionSheet<T extends string>({ visible, title, options, value, onClose, onSelect }: { visible: boolean; title: string; options: Array<{ label: string; value: T; description?: string }>; value?: T; onClose: () => void; onSelect: (value: T) => void }) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.overlay, { backgroundColor: theme.overlay }]} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: theme.surface, paddingBottom: Math.max(30, insets.bottom + 16) }]}>
        <View style={styles.sheetHeader}><AppText style={[type.heading, { color: theme.text }]}>{title}</AppText><IconButton label="Close" onPress={onClose} icon={<X size={20} color={theme.text} />} /></View>
        {options.map((option) => (
          <Pressable key={option.value} onPress={() => { onSelect(option.value); onClose(); }} style={({ pressed }) => [styles.option, { borderColor: theme.divider, backgroundColor: value === option.value ? theme.brandSoft : 'transparent', opacity: pressed ? 0.7 : 1 }]}>
            <View style={{ flex: 1 }}><AppText style={[type.bodyMedium, { color: value === option.value ? theme.brand : theme.text }]}>{option.label}</AppText>{option.description ? <AppText style={[type.caption, { color: theme.textMuted, marginTop: 2 }]}>{option.description}</AppText> : null}</View>
          </Pressable>
        ))}
      </View>
    </Modal>
  );
}

export function confirm(title: string, message: string, onConfirm: () => void, destructive = false) {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: destructive ? 'Delete' : 'Continue', style: destructive ? 'destructive' : 'default', onPress: onConfirm },
  ]);
}

const styles = StyleSheet.create({
  screenContent: { flexGrow: 1, padding: space.md, gap: space.lg },
  pageHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space.md },
  button: { minHeight: 44, paddingHorizontal: 16, borderRadius: radius.md, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonSmall: { minHeight: 36, paddingHorizontal: 12 },
  iconButton: { width: 40, height: 40, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 46, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 11 },
  searchField: { minHeight: 46, borderRadius: radius.pill, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 9, paddingLeft: 14, paddingRight: 7 },
  searchText: { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 0, paddingVertical: 0 },
  searchClear: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill, alignSelf: 'flex-start' },
  metricCard: { flex: 1, flexBasis: 0, minWidth: 0 },
  metricTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  metricIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
  listRow: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  rowIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
  empty: { minHeight: 180, alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderStyle: 'dashed', padding: 24, borderRadius: radius.xl },
  loading: { flex: 1, minHeight: 200, alignItems: 'center', justifyContent: 'center', gap: 12 },
  error: { gap: 8, padding: 16, borderWidth: 1, borderRadius: radius.lg },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  overlay: { ...StyleSheet.absoluteFillObject },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 30, gap: 4 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  option: { paddingVertical: 14, paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderRadius: radius.md },
});
