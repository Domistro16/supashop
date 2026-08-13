import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Check, ChevronLeft, ChevronRight, Palette, Store, User, Zap } from 'lucide-react-native';
import { hasApiConfiguration } from '@/lib/config';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { AppText, Button, Card, Input, Screen } from '@/components/ui';
import { palette, radius, space, type } from '@/theme/tokens';

const steps = [
  { label: 'Account', Icon: User },
  { label: 'Your Shop', Icon: Store },
  { label: 'Customize', Icon: Palette },
  { label: 'Plan', Icon: Zap },
] as const;

const colors = [
  { value: 'blue', color: palette.brand[500] },
  { value: 'purple', color: palette.purple },
  { value: 'emerald', color: palette.success[500] },
  { value: 'orange', color: palette.orange[500] },
  { value: 'pink', color: palette.pink },
  { value: 'neutral', color: palette.gray[600] },
] as const;

export default function SignUpScreen() {
  const { theme } = useTheme();
  const { signUp } = useAuth();
  const [step, setStep] = useState(1);
  const [agreed, setAgreed] = useState(false);
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '', shopName: '', shopAddress: '', heroTitle: '', heroSubtitle: '', primaryColor: 'blue' });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const update = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }));

  const next = () => {
    setError(null);
    if (step === 1) {
      if (!form.firstName.trim() || !form.lastName.trim() || !form.email.trim() || !form.password) return setError('Complete all required account fields.');
      if (form.password.length < 6) return setError('Use a password with at least 6 characters.');
      if (!agreed) return setError('Accept the Terms and Privacy Policy to continue.');
    }
    if (step === 2 && !form.shopName.trim()) return setError('Enter your shop name.');
    setStep((current) => Math.min(4, current + 1));
  };

  const submit = async () => {
    setLoading(true);
    setError(null);
    try {
      await signUp({
        email: form.email.trim(), password: form.password, firstName: form.firstName.trim(), lastName: form.lastName.trim(),
        shopName: form.shopName.trim(), shopAddress: form.shopAddress.trim() || undefined,
        heroTitle: form.heroTitle.trim() || undefined, heroSubtitle: form.heroSubtitle.trim() || undefined, primaryColor: form.primaryColor,
      });
      router.replace('/onboarding');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to create this shop.');
    } finally {
      setLoading(false);
    }
  };

  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <Screen contentStyle={styles.content}>
      <View style={styles.hero}>
        <Image source={require('../../assets/supashop-logo.png')} style={styles.logo} accessibilityLabel="SupaShop" />
        <AppText style={[type.title, { color: theme.text, textAlign: 'center' }]}>Create your SupaShop</AppText>
        <AppText style={{ color: theme.textMuted, textAlign: 'center' }}>Set up your business in a few simple steps.</AppText>
      </View>

      <View style={styles.stepper}>{steps.map(({ label, Icon }, index) => {
        const number = index + 1; const active = step === number; const done = step > number;
        return <View key={label} style={styles.stepItem}>
          <View style={[styles.stepIcon, { borderColor: active || done ? theme.brand : theme.border, backgroundColor: done ? theme.brand : active ? theme.brandSoft : theme.surface }]}>{done ? <Check size={15} color="#fff" /> : <Icon size={15} color={active ? theme.brand : theme.textSubtle} />}</View>
          <AppText style={[type.label, { color: active ? theme.brand : theme.textSubtle }]} numberOfLines={1}>{label}</AppText>
          {index < steps.length - 1 ? <View style={[styles.stepLine, { backgroundColor: done ? theme.brand : theme.border }]} /> : null}
        </View>;
      })}</View>

      <Card style={{ gap: 16 }}>
        {step === 1 ? <>
          <View><AppText style={[type.heading, { color: theme.text }]}>Create your account</AppText><AppText style={{ color: theme.textMuted }}>Let’s start with your personal details.</AppText></View>
          <View style={styles.twoColumn}><Input containerStyle={{ flex: 1 }} label="First name" value={form.firstName} onChangeText={update('firstName')} placeholder="Ada" /><Input containerStyle={{ flex: 1 }} label="Last name" value={form.lastName} onChangeText={update('lastName')} placeholder="Okafor" /></View>
          <Input label="Business email" value={form.email} onChangeText={update('email')} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" />
          <Input label="Password" value={form.password} onChangeText={update('password')} secureTextEntry placeholder="At least 6 characters" />
          <Pressable onPress={() => setAgreed((value) => !value)} style={styles.terms}><View style={[styles.checkbox, { borderColor: agreed ? theme.brand : theme.border, backgroundColor: agreed ? theme.brand : theme.surface }]}>{agreed ? <Check size={14} color="#fff" /> : null}</View><AppText style={{ color: theme.textMuted, flex: 1 }}>I agree to the Terms and Conditions and Privacy Policy.</AppText></Pressable>
        </> : null}
        {step === 2 ? <>
          <View><AppText style={[type.heading, { color: theme.text }]}>Set up your shop</AppText><AppText style={{ color: theme.textMuted }}>Tell us about your business.</AppText></View>
          <Input label="Shop name" value={form.shopName} onChangeText={update('shopName')} placeholder="e.g. Mama Titi’s Store" autoFocus />
          <Input label="Shop address (optional)" value={form.shopAddress} onChangeText={update('shopAddress')} placeholder="e.g. 12 Allen Avenue, Lagos" />
        </> : null}
        {step === 3 ? <>
          <View><AppText style={[type.heading, { color: theme.text }]}>Customize your storefront</AppText><AppText style={{ color: theme.textMuted }}>Personalize how customers see your shop. You can change this later.</AppText></View>
          <Input label="Hero title (optional)" value={form.heroTitle} onChangeText={update('heroTitle')} placeholder="Quality products at your doorstep" />
          <Input label="Hero subtitle (optional)" value={form.heroSubtitle} onChangeText={update('heroSubtitle')} placeholder="Browse our latest collection" />
          <View style={{ gap: 8 }}><AppText style={[type.bodyMedium, { color: theme.text }]}>Brand color</AppText><View style={styles.colors}>{colors.map((option) => <Pressable key={option.value} accessibilityLabel={`Use ${option.value} brand color`} onPress={() => update('primaryColor')(option.value)} style={[styles.colorOption, { backgroundColor: option.color, borderColor: form.primaryColor === option.value ? theme.text : 'transparent', transform: [{ scale: form.primaryColor === option.value ? 1.1 : 1 }] }]} />)}</View></View>
        </> : null}
        {step === 4 ? <>
          <View><AppText style={[type.heading, { color: theme.text }]}>Choose your plan</AppText><AppText style={{ color: theme.textMuted }}>Start free. Upgrade any time as your business grows.</AppText></View>
          <View style={[styles.plan, { borderColor: theme.brand, backgroundColor: theme.brandSoft }]}><View style={{ flex: 1, gap: 3 }}><AppText style={[type.subheading, { color: theme.text }]}>Free <AppText style={[type.bodyMedium, { color: theme.brand }]}>₦0 forever</AppText></AppText><AppText style={{ color: theme.textMuted }}>1 shop · Up to 100 products · Basic analytics · Storefront page</AppText></View><View style={[styles.selected, { backgroundColor: theme.brand }]}><Check size={14} color="#fff" /></View></View>
          <View style={[styles.plan, { borderColor: theme.border, opacity: 0.58 }]}><View><AppText style={[type.subheading, { color: theme.text }]}>Pro</AppText><AppText style={{ color: theme.textMuted }}>Advanced features — coming soon</AppText></View></View>
        </> : null}
        {error ? <AppText style={[type.caption, { color: theme.danger }]}>{error}</AppText> : null}
      </Card>

      <View style={styles.actions}>{step > 1 ? <Button label="Back" variant="outline" icon={<ChevronLeft size={16} color={theme.text} />} onPress={() => { setError(null); setStep((current) => current - 1); }} style={{ flex: 1 }} /> : <View style={{ flex: 1 }} />}{step < 4 ? <Button label="Continue" icon={<ChevronRight size={16} color="#fff" />} onPress={next} style={{ flex: 1 }} /> : <Button label="Create account" onPress={() => void submit()} loading={loading} disabled={!hasApiConfiguration} style={{ flex: 1 }} />}</View>
      <Pressable onPress={() => router.back()} style={styles.link}><AppText style={{ color: theme.textMuted }}>Already have an account? <AppText style={[type.bodyMedium, { color: theme.brand }]}>Sign in</AppText></AppText></Pressable>
    </Screen>
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  content: { padding: space.xl, gap: 20 }, hero: { alignItems: 'center', gap: 8 }, logo: { width: 62, height: 62, borderRadius: radius.xl },
  stepper: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 3 }, stepItem: { flex: 1, alignItems: 'center', gap: 5, position: 'relative' }, stepIcon: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, alignItems: 'center', justifyContent: 'center' }, stepLine: { position: 'absolute', height: 2, top: 15, left: '67%', width: '66%' },
  twoColumn: { flexDirection: 'row', gap: 10 }, terms: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 }, checkbox: { width: 20, height: 20, borderWidth: 1, borderRadius: 6, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 }, colorOption: { width: 32, height: 32, borderRadius: 16, borderWidth: 3 }, plan: { borderWidth: 1.5, borderRadius: radius.lg, padding: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 8 }, selected: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: 10 }, link: { alignSelf: 'center', padding: 8 },
});
