import { Redirect } from 'expo-router';
import { View } from 'react-native';
import { hasApiConfiguration } from '@/lib/config';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { AppText, Button, Card, LoadingState, Screen } from '@/components/ui';
import { type } from '@/theme/tokens';

export default function Index() {
  const { session, isBootstrapping } = useAuth();
  const { theme } = useTheme();

  if (isBootstrapping) return <Screen><LoadingState label="Opening SupaShop…" /></Screen>;

  if (!hasApiConfiguration) {
    return (
      <Screen contentStyle={{ justifyContent: 'center' }}>
        <Card style={{ gap: 14 }}>
          <AppText style={[type.title, { color: theme.text }]}>Connect SupaShop Mobile</AppText>
          <AppText style={{ color: theme.textMuted }}>Add the deployed web app origin as EXPO_PUBLIC_API_URL in mobile/.env, then restart Expo. The mobile app intentionally has no mock or fallback backend.</AppText>
          <View style={{ marginTop: 4 }}><Button label="Open sign in" variant="outline" onPress={() => undefined} disabled /></View>
        </Card>
      </Screen>
    );
  }

  return <Redirect href={session ? '/dashboard' : '/signin'} />;
}
