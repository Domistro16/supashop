import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, ApiError } from '@/lib/api';

export type OfflineSalePayload = {
  clientTempId: string;
  items: Array<{ productId: string; quantity: number; price: number; discountPercent?: number; unitMode?: 'piece' | 'pack'; packQuantity?: number; packSize?: number; packName?: string | null; packPrice?: number | null }>;
  totalAmount: number;
  customerId?: string;
  createdAt: string;
};

const keyFor = (shopId: string) => `supashop.mobile.offline-sales.${shopId}`;

async function load(shopId: string): Promise<OfflineSalePayload[]> {
  const raw = await AsyncStorage.getItem(keyFor(shopId));
  if (!raw) return [];
  try { return JSON.parse(raw) as OfflineSalePayload[]; } catch { return []; }
}
export async function queueOfflineSale(shopId: string, sale: Omit<OfflineSalePayload, 'clientTempId' | 'createdAt'>) {
  const queued = await load(shopId);
  const next: OfflineSalePayload = {
    ...sale,
    clientTempId: `mobile-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    createdAt: new Date().toISOString(),
  };
  await AsyncStorage.setItem(keyFor(shopId), JSON.stringify([...queued, next]));
  return next;
}

export async function queuedSaleCount(shopId?: string) {
  return shopId ? (await load(shopId)).length : 0;
}

/**
 * The backend endpoint is idempotent by clientTempId, so it is safe to retry
 * this whenever a screen regains connectivity or is manually refreshed.
 */
export async function syncOfflineSales(shopId?: string) {
  if (!shopId) return { synced: 0, remaining: 0 };
  const queued = await load(shopId);
  if (!queued.length) return { synced: 0, remaining: 0 };
  try {
    const result = await api.pos.sync(queued);
    const syncedIds = new Set(result.synced.map((item) => item.clientTempId));
    const remaining = queued.filter((sale) => !syncedIds.has(sale.clientTempId));
    await AsyncStorage.setItem(keyFor(shopId), JSON.stringify(remaining));
    return { synced: result.synced.length, remaining: remaining.length };
  } catch (cause) {
    if (cause instanceof ApiError && cause.status && cause.status >= 400 && cause.status < 500) {
      // Keep the queue intact for an operator to resolve; no sale is discarded.
      return { synced: 0, remaining: queued.length };
    }
    return { synced: 0, remaining: queued.length };
  }
}

export function isNetworkFailure(cause: unknown) {
  if (cause instanceof ApiError) return false;
  const message = cause instanceof Error ? cause.message.toLowerCase() : '';
  return cause instanceof TypeError || /network|fetch|offline|timeout|connection/.test(message);
}
