import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { LockKeyhole, Store } from 'lucide-react-native';
import { hasApiConfiguration } from '@/lib/config';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { AppText, Button, Card, Input, Screen } from '@/components/ui';
import { radius, space, type } from '@/theme/tokens';

export default function SignInScreen() {
  const { theme } = useTheme();
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!email.trim() || !password) return setError('Enter your email address and password.');
    setLoading(true);
    setError(null);
    try {
      await signIn(email.trim(), password);
      router.replace('/dashboard');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen contentStyle={styles.content}>
        <View style={styles.hero}><View style={[styles.logo, { backgroundColor: theme.brand }]}><Store color="#fff" size={28} /></View><AppText style={[type.display, { color: theme.text, textAlign: 'center' }]}>Welcome back</AppText><AppText style={{ color: theme.textMuted, textAlign: 'center' }}>Sign in to manage your shop from anywhere.</AppText></View>
        <Card style={{ gap: 16 }}>
          {!hasApiConfiguration ? <View style={[styles.notice, { backgroundColor: theme.warningSoft }]}><LockKeyhole size={18} color={theme.warning} /><AppText style={[type.bodyMedium, { color: theme.warning, flex: 1 }]}>Set EXPO_PUBLIC_API_URL in mobile/.env before connecting.</AppText></View> : null}
          <Input label="Email address" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholder="you@example.com" editable={!loading} />
          <Input label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="Your password" editable={!loading} onSubmitEditing={() => void submit()} />
          {error ? <AppText style={[type.caption, { color: theme.danger }]}>{error}</AppText> : null}
          <Button label="Sign in" onPress={() => void submit()} loading={loading} disabled={!hasApiConfiguration} />
        </Card>
        <Pressable onPress={() => router.push('/signup')} style={styles.link}><AppText style={{ color: theme.textMuted }}>New to SupaShop? <AppText style={[type.bodyMedium, { color: theme.brand }]}>Create your shop</AppText></AppText></Pressable>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { justifyContent: 'center', padding: space.xl, gap: 22 },
  hero: { alignItems: 'center', gap: 10, marginBottom: 8 },
  logo: { width: 62, height: 62, borderRadius: radius.xl, alignItems: 'center', justifyContent: 'center' },
  notice: { borderRadius: radius.md, padding: 12, flexDirection: 'row', gap: 8, alignItems: 'center' },
  link: { alignSelf: 'center', padding: 8 },
});
