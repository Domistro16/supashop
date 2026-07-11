import { Stack, useLocalSearchParams } from 'expo-router';
import { StoreShell } from '@/components/StoreShell';
import { StorefrontProvider } from '@/providers/StorefrontProvider';

export default function StorefrontLayout() {
  const { shopName } = useLocalSearchParams<{ shopName: string }>();
  if (!shopName) return null;
  return <StorefrontProvider shopName={shopName}><StoreShell><Stack screenOptions={{ headerShown: false }} /></StoreShell></StorefrontProvider>;
}
