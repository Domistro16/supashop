import { useLocalSearchParams } from 'expo-router';
import { StoreHomeScreen } from '@/screens/storefront';

export default function StoreHomeRoute() {
  const { shopName } = useLocalSearchParams<{ shopName: string }>();
  return <StoreHomeScreen shopName={shopName} />;
}
