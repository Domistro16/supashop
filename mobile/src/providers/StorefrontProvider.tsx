import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { PropsWithChildren, createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api, CustomerSession, Product } from '@/lib/api';

export type CartLine = { product: Product; quantity: number };
export type CartUnitMode = 'piece' | 'pack';
export type StoreCartLine = {
  id: string;
  product: Product;
  unitMode: CartUnitMode;
  unitQuantity: number;
};

type StorefrontContextValue = {
  shopName: string;
  cart: StoreCartLine[];
  cartCount: number;
  customer: CustomerSession | null;
  ready: boolean;
  add: (product: Product, unitMode?: CartUnitMode) => void;
  setQuantity: (lineId: string, quantity: number) => void;
  remove: (lineId: string) => void;
  clearCart: () => Promise<void>;
  signInCustomer: (email: string, password: string) => Promise<CustomerSession>;
  signOutCustomer: () => Promise<void>;
  signUpCustomer: (data: { name: string; email: string; phone: string; password: string }) => Promise<void>;
};

const StorefrontContext = createContext<StorefrontContextValue | null>(null);

function cartKey(shopName: string) { return `supashop.mobile.cart.${shopName.toLowerCase()}`; }
function customerKey(shopName: string) { return `supashop.mobile.customer.${shopName.toLowerCase()}`; }

export function StorefrontProvider({ shopName, children }: PropsWithChildren<{ shopName: string }>) {
  const [cart, setCart] = useState<StoreCartLine[]>([]);
  const [customer, setCustomer] = useState<CustomerSession | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    setReady(false);
    void (async () => {
      const [savedCart, savedCustomer] = await Promise.all([AsyncStorage.getItem(cartKey(shopName)), SecureStore.getItemAsync(customerKey(shopName))]);
      if (!active) return;
      try {
        const parsed = savedCart ? JSON.parse(savedCart) as Array<StoreCartLine | CartLine> : [];
        setCart(parsed.flatMap((line) => {
          const product = line.product;
          if (!product) return [];
          const unitMode = 'unitMode' in line && line.unitMode === 'pack' ? 'pack' : 'piece';
          const unitQuantity = Math.max(1, Math.floor('unitQuantity' in line ? Number(line.unitQuantity) : Number(line.quantity)) || 1);
          return [{ id: `${product.id}:${unitMode}`, product, unitMode, unitQuantity }];
        }));
      } catch { setCart([]); }
      try { setCustomer(savedCustomer ? JSON.parse(savedCustomer) as CustomerSession : null); } catch { setCustomer(null); }
      setReady(true);
    })();
    return () => { active = false; };
  }, [shopName]);

  const add = (product: Product, unitMode: CartUnitMode = 'piece') => {
    setCart((cart) => {
      const id = `${product.id}:${unitMode}`;
      const packSize = Math.max(1, Number(product.packSize) || 1);
      if (unitMode === 'pack' && (packSize <= 1 || product.stock < packSize)) return cart;
      const line = cart.find((item) => item.id === id);
      const maxQuantity = unitMode === 'pack' ? Math.floor(product.stock / packSize) : product.stock;
      const next = !line
        ? [...cart, { id, product, unitMode, unitQuantity: 1 }]
        : cart.map((item) => item.id === id ? { ...item, product, unitQuantity: Math.min(maxQuantity, line.unitQuantity + 1) } : item);
      void AsyncStorage.setItem(cartKey(shopName), JSON.stringify(next));
      return next;
    });
  };

  // persistCart accepts a value so the functional setters below are kept explicit.
  const setQuantity = (lineId: string, quantity: number) => {
    setCart((current) => {
      const next = quantity <= 0 ? current.filter((line) => line.id !== lineId) : current.map((line) => {
        if (line.id !== lineId) return line;
        const packSize = Math.max(1, Number(line.product.packSize) || 1);
        const maximum = line.unitMode === 'pack' ? Math.floor(line.product.stock / packSize) : line.product.stock;
        return { ...line, unitQuantity: Math.min(maximum, Math.max(1, Math.floor(quantity))) };
      });
      void AsyncStorage.setItem(cartKey(shopName), JSON.stringify(next));
      return next;
    });
  };

  const remove = (lineId: string) => setQuantity(lineId, 0);
  const clearCart = async () => { setCart([]); await AsyncStorage.removeItem(cartKey(shopName)); };
  const signInCustomer = async (email: string, password: string) => { const session = await api.storefront.customerSignIn(email, password); setCustomer(session); await SecureStore.setItemAsync(customerKey(shopName), JSON.stringify(session)); return session; };
  const signOutCustomer = async () => { setCustomer(null); await SecureStore.deleteItemAsync(customerKey(shopName)); };
  const signUpCustomer = async (data: { name: string; email: string; phone: string; password: string }) => { await api.storefront.customerSignUp({ ...data, shopName }); };

  const value = useMemo<StorefrontContextValue>(() => ({
    shopName,
    cart,
    cartCount: cart.reduce((sum, line) => sum + line.unitQuantity, 0),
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
