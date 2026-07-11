import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { PropsWithChildren, createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api, CustomerSession, Product } from '@/lib/api';

export type CartLine = { product: Product; quantity: number };

type StorefrontContextValue = {
  shopName: string;
  cart: CartLine[];
  cartCount: number;
  customer: CustomerSession | null;
  ready: boolean;
  add: (product: Product) => void;
  setQuantity: (productId: string, quantity: number) => void;
  remove: (productId: string) => void;
  clearCart: () => Promise<void>;
  signInCustomer: (email: string, password: string) => Promise<CustomerSession>;
  signOutCustomer: () => Promise<void>;
  signUpCustomer: (data: { name: string; email: string; phone: string; password: string }) => Promise<void>;
};

const StorefrontContext = createContext<StorefrontContextValue | null>(null);

function cartKey(shopName: string) { return `supashop.mobile.cart.${shopName.toLowerCase()}`; }
function customerKey(shopName: string) { return `supashop.mobile.customer.${shopName.toLowerCase()}`; }

export function StorefrontProvider({ shopName, children }: PropsWithChildren<{ shopName: string }>) {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customer, setCustomer] = useState<CustomerSession | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    setReady(false);
    void (async () => {
      const [savedCart, savedCustomer] = await Promise.all([AsyncStorage.getItem(cartKey(shopName)), SecureStore.getItemAsync(customerKey(shopName))]);
      if (!active) return;
      try { setCart(savedCart ? JSON.parse(savedCart) as CartLine[] : []); } catch { setCart([]); }
      try { setCustomer(savedCustomer ? JSON.parse(savedCustomer) as CustomerSession : null); } catch { setCustomer(null); }
      setReady(true);
    })();
    return () => { active = false; };
  }, [shopName]);

  const add = (product: Product) => {
    setCart((cart) => {
      const line = cart.find((item) => item.product.id === product.id);
      const next = !line
        ? [...cart, { product, quantity: Math.min(1, product.stock) }]
        : cart.map((item) => item.product.id === product.id ? { ...item, product, quantity: Math.min(product.stock, line.quantity + 1) } : item);
      void AsyncStorage.setItem(cartKey(shopName), JSON.stringify(next));
      return next;
    });
  };

  // persistCart accepts a value so the functional setters below are kept explicit.
  const setQuantity = (productId: string, quantity: number) => {
    setCart((current) => {
      const next = quantity <= 0 ? current.filter((line) => line.product.id !== productId) : current.map((line) => line.product.id === productId ? { ...line, quantity: Math.min(line.product.stock, quantity) } : line);
      void AsyncStorage.setItem(cartKey(shopName), JSON.stringify(next));
      return next;
    });
  };

  const remove = (productId: string) => setQuantity(productId, 0);
  const clearCart = async () => { setCart([]); await AsyncStorage.removeItem(cartKey(shopName)); };
  const signInCustomer = async (email: string, password: string) => { const session = await api.storefront.customerSignIn(email, password); setCustomer(session); await SecureStore.setItemAsync(customerKey(shopName), JSON.stringify(session)); return session; };
  const signOutCustomer = async () => { setCustomer(null); await SecureStore.deleteItemAsync(customerKey(shopName)); };
  const signUpCustomer = async (data: { name: string; email: string; phone: string; password: string }) => { await api.storefront.customerSignUp({ ...data, shopName }); };

  const value = useMemo<StorefrontContextValue>(() => ({
    shopName,
    cart,
    cartCount: cart.reduce((sum, line) => sum + line.quantity, 0),
    customer,
    ready,
    add,
    setQuantity,
    remove,
    clearCart,
    signInCustomer,
    signOutCustomer,
    signUpCustomer,
  }), [shopName, cart, customer, ready]);

  return <StorefrontContext.Provider value={value}>{children}</StorefrontContext.Provider>;
}

export function useStorefront() {
  const value = useContext(StorefrontContext);
  if (!value) throw new Error('useStorefront must be used inside StorefrontProvider');
  return value;
}
