import { useLocalSearchParams } from 'expo-router';
import { StoreAccountScreen, StoreCartScreen, StoreHomeScreen, StoreOrderDetailScreen, StoreOrdersScreen, StoreSignInScreen, StoreSignUpScreen } from '@/screens/storefront';

function partsOf(value: string | string[] | undefined) {
  return Array.isArray(value) ? value : value ? [value] : [];
}
export default function StorefrontRouteRenderer() {
  const { shopName, path } = useLocalSearchParams<{ shopName: string; path?: string | string[] }>();
  const [first, second] = partsOf(path);
  if (first === 'cart') return <StoreCartScreen shopName={shopName} />;
  if (first === 'signin') return <StoreSignInScreen shopName={shopName} />;
  if (first === 'signup') return <StoreSignUpScreen shopName={shopName} />;
  if (first === 'orders') return <StoreOrdersScreen shopName={shopName} />;
  if (first === 'account') return <StoreAccountScreen shopName={shopName} />;
  if (first === 'order' && second) return <StoreOrderDetailScreen shopName={shopName} orderId={second} />;
  return <StoreHomeScreen shopName={shopName} />;
}
