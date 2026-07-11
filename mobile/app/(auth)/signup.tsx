import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Store } from 'lucide-react-native';
import { hasApiConfiguration } from '@/lib/config';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { AppText, Button, Card, Input, Screen } from '@/components/ui';
import { radius, space, type } from '@/theme/tokens';

export default function SignUpScreen() {
  const { theme } = useTheme();
  const { signUp } = useAuth();
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '', shopName: '', shopAddress: '' });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const update = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async () => {
    if (!form.firstName.trim() || !form.lastName.trim() || !form.email.trim() || !form.password || !form.shopName.trim()) return setError('Complete all required fields.');
    if (form.password.length < 6) return setError('Use a password with at least 6 characters.');
    setLoading(true);
    setError(null);
    try {
      await signUp({ ...form, email: form.email.trim(), firstName: form.firstName.trim(), lastName: form.lastName.trim(), shopName: form.shopName.trim(), shopAddress: form.shopAddress.trim() || undefined });
      router.replace('/onboarding');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to create this shop.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen contentStyle={styles.content}>
        <View style={styles.hero}><View style={[styles.logo, { backgroundColor: theme.brand }]}><Store color="#fff" size={26} /></View><AppText style={[type.title, { color: theme.text, textAlign: 'center' }]}>Create your SupaShop</AppText><AppText style={{ color: theme.textMuted, textAlign: 'center' }}>Your staff, inventory and storefront use one live backend.</AppText></View>
        <Card style={{ gap: 14 }}>
          <View style={styles.twoColumn}><Input containerStyle={{ flex: 1 }} label="First name" value={form.firstName} onChangeText={update('firstName')} placeholder="Ada" /><Input containerStyle={{ flex: 1 }} label="Last name" value={form.lastName} onChangeText={update('lastName')} placeholder="Okafor" /></View>
          <Input label="Business email" value={form.email} onChangeText={update('email')} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" />
          <Input label="Password" value={form.password} onChangeText={update('password')} secureTextEntry placeholder="At least 6 characters" />
          <Input label="Shop name" value={form.shopName} onChangeText={update('shopName')} placeholder="Supa Store" />
          <Input label="Shop address (optional)" value={form.shopAddress} onChangeText={update('shopAddress')} placeholder="Lagos, Nigeria" />
          {error ? <AppText style={[type.caption, { color: theme.danger }]}>{error}</AppText> : null}
          <Button label="Create account" onPress={() => void submit()} loading={loading} disabled={!hasApiConfiguration} />
        </Card>
        <Pressable onPress={() => router.back()} style={styles.link}><AppText style={{ color: theme.textMuted }}>Already have an account? <AppText style={[type.bodyMedium, { color: theme.brand }]}>Sign in</AppText></AppText></Pressable>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.xl, gap: 20 },
  hero: { alignItems: 'center', gap: 8 },
  logo: { width: 56, height: 56, borderRadius: radius.xl, alignItems: 'center', justifyContent: 'center' },
  twoColumn: { flexDirection: 'row', gap: 10 },
  link: { alignSelf: 'center', padding: 8 },
});
