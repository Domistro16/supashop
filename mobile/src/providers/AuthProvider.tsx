import * as SecureStore from 'expo-secure-store';
import { PropsWithChildren, createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, apiClient, ApiSession, AuthResponse, Shop, User } from '@/lib/api';

const SESSION_KEY = 'supashop.mobile.admin-session.v1';

export type AdminSession = {
  user: User;
  shops: Shop[];
  accessToken: string;
  refreshToken?: string;
  shopId?: string;
};

type AuthContextValue = {
  session: AdminSession | null;
  isBootstrapping: boolean;
  currentShop: Shop | null;
  signIn: (email: string, password: string) => Promise<AdminSession>;
  signUp: (data: { email: string; password: string; firstName: string; lastName: string; shopName: string; shopAddress?: string; heroTitle?: string; heroSubtitle?: string; primaryColor?: string }) => Promise<AdminSession>;
  signOut: () => Promise<void>;
  selectShop: (shopId: string) => Promise<void>;
  refreshIdentity: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function toSession(response: AuthResponse, previousShopId?: string): AdminSession {
  const selected = response.shops.some((shop) => shop.id === previousShopId) ? previousShopId : response.shops[0]?.id;
  return {
    user: response.user,
    shops: response.shops,
    accessToken: response.token,
    refreshToken: response.refreshToken,
    shopId: selected,
  };
}
export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<AdminSession | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);

  const persist = useCallback(async (next: AdminSession | null) => {
    if (!next) {
      await SecureStore.deleteItemAsync(SESSION_KEY);
      return;
    }
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(next));
  }, []);

  const configureClient = useCallback((next: AdminSession | null) => {
    if (!next) {
      apiClient.clearSession();
      return;
    }
    apiClient.setSession(
      { accessToken: next.accessToken, refreshToken: next.refreshToken, shopId: next.shopId },
      async (tokens) => {
        setSession((current) => {
          if (!current) return current;
          const refreshed = { ...current, ...tokens };
          void persist(refreshed);
          return refreshed;
        });
      },
    );
  }, [persist]);

  useEffect(() => {
    void (async () => {
      try {
        const raw = await SecureStore.getItemAsync(SESSION_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as AdminSession;
          if (saved.accessToken && saved.user && Array.isArray(saved.shops)) {
            setSession(saved);
            configureClient(saved);
          }
        }
      } finally {
        setIsBootstrapping(false);
      }
    })();
  }, [configureClient]);

  const commit = useCallback(async (next: AdminSession | null) => {
    setSession(next);
    configureClient(next);
    await persist(next);
  }, [configureClient, persist]);

  const signIn = async (email: string, password: string) => {
    const response = await api.auth.signIn(email, password);
    const next = toSession(response, session?.shopId);
    await commit(next);
    return next;
  };

  const signUp = async (data: Parameters<AuthContextValue['signUp']>[0]) => {
    const response = await api.auth.signUp(data);
    const next = toSession(response, session?.shopId);
    await commit(next);
    return next;
  };

  const signOut = async () => {
    try {
      await api.auth.signOut();
    } catch {
      // Local credential removal must still succeed when a device is offline.
    }
    await commit(null);
  };

  const selectShop = async (shopId: string) => {
    if (!session?.shops.some((shop) => shop.id === shopId)) throw new Error('That shop is not available in this account.');
    const next = { ...session, shopId };
    await commit(next);
  };

  const refreshIdentity = async () => {
    const identity = await api.auth.getMe();
    if (!session) return;
    const next = {
      ...session,
      user: identity.user,
      shops: identity.shops,
      shopId: identity.shops.some((shop) => shop.id === session.shopId) ? session.shopId : identity.shops[0]?.id,
    };
    await commit(next);
  };

  const currentShop = session?.shops.find((shop) => shop.id === session.shopId) || null;
  const value = useMemo<AuthContextValue>(() => ({ session, isBootstrapping, currentShop, signIn, signUp, signOut, selectShop, refreshIdentity }), [session, isBootstrapping, currentShop]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}

export function configureApiForSession(session: ApiSession) {
  apiClient.setSession(session);
}
