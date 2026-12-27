/**
 * API Client for SupaShop Backend
 * Replaces Supabase client with REST API calls
 */

const API_BASE_URL = typeof window !== 'undefined'
  ? (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000') + '/api'
  : 'http://localhost:3000/api';

// Types
export interface User {
  id: string;
  email: string;
  name: string;
}

export interface Shop {
  id: string;
  name: string;
  address?: string | null;
  target?: number;
  transferBankName?: string | null;
  transferAccountName?: string | null;
  transferAccountNumber?: string | null;
  role: string;
  permissions: string[];
  joinedAt?: string;
  onboardingCompleted?: boolean;
  isOwner?: boolean;
  owner?: {
    id: string;
    name: string;
    email: string;
  };
}

export interface AuthResponse {
  user: User;
  token: string;
  shops: Shop[];
}

export interface Product {
  id: string;
  name: string;
  stock: number | string;
  unitLabel?: string;
  allowDecimalQty?: boolean;
  price: string | number;
  costPrice?: string | number;
  categoryName?: string;
  supplierId?: string | null;
  supplier?: {
    id: string;
    name: string;
  } | null;
  barcode?: string | null;
  packSize?: number;
  packName?: string | null;
  packPrice?: string | number | null;
  units?: ProductUnit[];
  createdAt: string;
  updatedAt: string;
}

export interface Sale {
  id: string;
  orderId: string;
  totalAmount: string | number;
  createdAt: string;
  staff?: {
    id: string;
    name: string;
    email: string;
  };
  customer?: {
    id: string;
    name: string;
    phone?: string;
  } | null;
  saleItems?: {
    id: string;
    saleId: string;
    productId: string;
    quantity: number;
    unitMode?: 'piece' | 'pack' | null;
    packQuantity?: number | null;
    packSize?: number | null;
    packName?: string | null;
    packPrice?: string | number | null;
    price: string | number;
    product?: {
      id: string;
      name: string;
      costPrice?: string | number | null;
    };
  }[];
  // Payment tracking
  paymentType?: 'full' | 'installment' | 'credit';
  paymentMethod?: 'cash' | 'bank_transfer' | 'card';
  bankName?: string;
  accountNumber?: string;
  amountPaid?: string | number;
  outstandingBalance?: string | number;
  paymentStatus?: 'completed' | 'pending';
  installments?: Installment[];
  proofOfPayment?: string | null; // URL to uploaded receipt image
  isOnlineOrder?: boolean;
  orderStatus?: string;
  creditDueDate?: string | null;
  deliveryAddress?: string | null;
  deliveryFee?: string | number | null;
  deliveryRecipient?: string | null;
  riderName?: string | null;
  dispatchedAt?: string | null;
  deliveredAt?: string | null;
  proofOfDelivery?: string | null;
}

export interface ProductUnit {
  id: string;
  productId: string;
  name: string;
  conversionFactor: number;
  sellingPrice: string | number;
  purchaseCost?: string | number | null;
  minimumOrderQty: number;
  orderMultiple: number;
  priceTiers?: Array<{ id: string; minQuantity: number; maxQuantity?: number | null; price: string | number }>;
}

export interface SaleItem {
  id: string;
  saleId: string;
  productId: string;
  quantity: number;
  unitMode?: 'piece' | 'pack' | null;
  packQuantity?: number | null;
  packSize?: number | null;
  packName?: string | null;
  packPrice?: string | number | null;
  price: string | number;
  product?: {
    id: string;
    name: string;
    costPrice?: string | number | null;
  };
}

export interface Installment {
  id: string;
  saleId: string;
  amount: string | number;
  paymentMethod: 'cash' | 'bank_transfer' | 'card';
  bankName?: string;
  accountNumber?: string;
  proofOfPayment?: string | null;
  notes?: string | null;
  createdAt: string;
}

export interface InstallmentInput {
  amount: number;
  paymentMethod: 'cash' | 'bank_transfer' | 'card';
  bankName?: string;
  accountNumber?: string;
  notes?: string;
}

export interface PurchaseOrder {
  id: string; poNumber: string; supplierId: string; shopId: string; status: string;
  totalAmount: string | number; amountPaid?: string | number; transportCost?: string | number;
  supplierInvoiceNumber?: string | null; expectedAt?: string | null; dueDate?: string | null; notes?: string | null; createdAt: string;
  supplier?: { id: string; name: string };
  items?: Array<{ id: string; productId: string; quantityOrdered: number; quantityReceived: number; unitCost: string | number; product?: { id: string; name: string } }>;
}

export interface Staff {
  id: string;
  name: string;
  email: string;
  role: string;
  roleId: string;
  joinedAt: string;
}

export interface Role {
  id: string;
  name: string;
  description?: string;
  isSystem: boolean;
  permissions: Permission[];
  staffCount?: number;
}

export interface Permission {
  id: string;
  name: string;
  description?: string;
  category: string;
}

// Storage for auth token and current shop
let authToken: string | null = null;
let currentShopId: string | null = null;

// Initialize from localStorage if available (client-side only)
if (typeof window !== 'undefined') {
  authToken = localStorage.getItem('auth_token');
  currentShopId = localStorage.getItem('current_shop_id');
}

// Helper function to get headers
function getHeaders(includeShopId = false): HeadersInit {
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };

  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  if (includeShopId && currentShopId) {
    headers['x-shop-id'] = currentShopId;
  }

  return headers;
}

// Helper function for API calls
async function apiCall<T>(
  endpoint: string,
  options: RequestInit = {},
  includeShopId = false
): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  const headers = getHeaders(includeShopId);

  const response = await fetch(url, {
    ...options,
    headers: {
      ...headers,
      ...options.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `HTTP ${response.status}: ${response.statusText}`);
  }

  if (response.status === 204) {
    return {} as T;
  }

  return response.json();
}

// ============================================
// Authentication API
// ============================================

export const auth = {
  signUp: async (data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    shopName: string;
    shopAddress?: string;
    heroTitle?: string;
    heroSubtitle?: string;
    primaryColor?: string;
  }): Promise<AuthResponse> => {
    const response = await apiCall<AuthResponse>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(data),
    });

    // Store token and shop ID
    authToken = response.token;
    localStorage.setItem('auth_token', response.token);

    if (response.shops.length > 0) {
      currentShopId = response.shops[0].id;
      localStorage.setItem('current_shop_id', response.shops[0].id);
    }

    return response;
  },

  signIn: async (email: string, password: string): Promise<AuthResponse> => {
    const response = await apiCall<AuthResponse>('/auth/signin', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    // Store token
    authToken = response.token;
    localStorage.setItem('auth_token', response.token);

    // Store first shop as default
    if (response.shops.length > 0) {
      const savedShopId = localStorage.getItem('current_shop_id');
      const shopExists = response.shops.find(s => s.id === savedShopId);

      if (!shopExists) {
        currentShopId = response.shops[0].id;
        localStorage.setItem('current_shop_id', response.shops[0].id);
      } else {
        currentShopId = savedShopId;
      }
    }

    return response;
  },

  signOut: async (): Promise<void> => {
    authToken = null;
    currentShopId = null;
    localStorage.removeItem('auth_token');
    localStorage.removeItem('current_shop_id');
  },

  getUser: async (): Promise<{ user: User; shops: Shop[] }> => {
    return apiCall('/auth/me');
  },

  updateProfile: async (data: { name: string }): Promise<{ user: User }> => {
    return apiCall('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  changePassword: async (data: {
    currentPassword: string;
    newPassword: string;
  }): Promise<{ message: string }> => {
    return apiCall('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(data),
    }, true);
  },
};

// ============================================
// Shop API
// ============================================

export const shops = {
  getMyShops: async (): Promise<Shop[]> => {
    return apiCall('/shops/my-shops');
  },

  getCurrent: async (): Promise<Shop> => {
    return apiCall('/shops', {}, true);
  },

  update: async (data: { name?: string; address?: string; target?: number }): Promise<Shop> => {
    return apiCall('/shops', {
      method: 'PUT',
      body: JSON.stringify(data),
    }, true);
  },

  updateSettings: async (shopId: string, data: {
    name?: string;
    address?: string;
    heroTitle?: string;
    heroSubtitle?: string;
    primaryColor?: string;
    isStorefrontEnabled?: boolean;
    onboardingCompleted?: boolean;
  }): Promise<{ shop: any }> => {
    return apiCall(`/shops/${shopId}/settings`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }, true);
  },

  completeOnboarding: async (shopId: string): Promise<{ shop: any }> => {
    return apiCall(`/shops/${shopId}/settings`, {
      method: 'PUT',
      body: JSON.stringify({ onboardingCompleted: true }),
    }, true);
  },

  setCurrentShop: (shopId: string): void => {
    currentShopId = shopId;
    localStorage.setItem('current_shop_id', shopId);
  },

  getCurrentShopId: (): string | null => {
    return currentShopId;
  },
};

// ============================================
// Products API
// ============================================

export const products = {
  getAll: async (): Promise<Product[]> => {
    return apiCall('/products', {}, true);
  },

  getById: async (id: string): Promise<Product> => {
    return apiCall(`/products/${id}`, {}, true);
  },

  create: async (data: {
    name: string;
    stock: number;
    unitLabel?: string;
    allowDecimalQty?: boolean;
    price: number;
    costPrice?: number;
    categoryName?: string;
    supplierId?: string;
    barcode?: string | null;
    packSize?: number;
    packName?: string | null;
    packPrice?: number | null;
  }): Promise<Product> => {
    return apiCall('/products', {
      method: 'POST',
      body: JSON.stringify(data),
    }, true);
  },

  update: async (id: string, data: {
    name?: string;
    stock?: number;
    unitLabel?: string;
    allowDecimalQty?: boolean;
    price?: number;
    costPrice?: number;
    categoryName?: string;
    supplierId?: string;
    barcode?: string | null;
    packSize?: number;
    packName?: string | null;
    packPrice?: number | null;
  }): Promise<Product> => {
    return apiCall(`/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }, true);
  },

  delete: async (id: string): Promise<void> => {
    return apiCall(`/products/${id}`, {
      method: 'DELETE',
    }, true);
  },

  getCategories: async (): Promise<string[]> => {
    return apiCall('/products/categories', {}, true);
  },

  getByBarcode: async (barcode: string): Promise<Product | null> => {
    try {
      return await apiCall(`/products/barcode/${encodeURIComponent(barcode)}`, {}, true);
    } catch (error: any) {
      if (error?.status === 404 || /not found/i.test(error?.message || '')) {
        return null;
      }
      throw error;
    }
  },

};

export const catalogueImport = {
  map: async (headers: string[], rows: string[][]): Promise<{ mapping: Record<string, string> }> => apiCall('/catalogue-import/map', { method: 'POST', body: JSON.stringify({ headers, rows }) }, true),
};

// ============================================
// Sales API
// ============================================

export const sales = {
  getAll: async (): Promise<Sale[]> => {
    return apiCall('/sales', {}, true);
  },

  getById: async (id: string): Promise<Sale & { saleItems: SaleItem[] }> => {
    return apiCall(`/sales/${id}`, {}, true);
  },

  create: async (data: {
    items: Array<{ productId: string; quantity: number; price: number; discountPercent?: number; unitMode?: 'piece' | 'pack'; packQuantity?: number; productUnitId?: string; unitQuantity?: number }>;
    totalAmount: number;
    customerId?: string;
    paymentType?: 'full' | 'installment' | 'credit';
    paymentMethod?: 'cash' | 'bank_transfer' | 'card';
    bankName?: string;
    accountNumber?: string;
    amountPaid?: number;
    notes?: string;
    installments?: InstallmentInput[];
    pointsRedeemed?: number;
    creditDueDate?: string;
  }): Promise<Sale> => {
    return apiCall('/sales', {
      method: 'POST',
      body: JSON.stringify(data),
    }, true);
  },

  getItems: async (saleId: string): Promise<SaleItem[]> => {
    return apiCall(`/sales/${saleId}/items`, {}, true);
  },

  getInstallments: async (saleId: string): Promise<Installment[]> => {
    return apiCall(`/sales/${saleId}/installments`, {}, true);
  },

  getRecentItems: async (limit = 10): Promise<SaleItem[]> => {
    return apiCall(`/sales/recent-items?limit=${limit}`, {}, true);
  },

  updatePayment: async (saleId: string, data: {
    amountPaid: number;
    paymentMethod?: 'cash' | 'bank_transfer' | 'card';
    notes?: string;
    proofOfPayment?: string;
  }): Promise<Sale> => {
    return apiCall(`/sales/${saleId}/payment`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }, true);
  },
};

export const purchaseOrders = {
  list: async (): Promise<{ purchaseOrders: PurchaseOrder[] }> => apiCall('/purchase-orders', {}, true),
  create: async (data: { supplierId: string; items: Array<{ productId: string; quantityOrdered: number; unitCost: number }>; notes?: string; supplierInvoiceNumber?: string; expectedAt?: string; transportCost?: number; amountPaid?: number; dueDate?: string }): Promise<{ purchaseOrder: PurchaseOrder }> => apiCall('/purchase-orders', { method: 'POST', body: JSON.stringify(data) }, true),
  send: async (id: string): Promise<{ purchaseOrder: PurchaseOrder }> => apiCall(`/purchase-orders/${id}/send`, { method: 'POST' }, true),
  receive: async (id: string, items?: Array<{ itemId: string; quantityReceived: number }>): Promise<{ purchaseOrder: PurchaseOrder }> => apiCall(`/purchase-orders/${id}/receive`, { method: 'POST', body: JSON.stringify({ items }) }, true),
  cancel: async (id: string): Promise<{ purchaseOrder: PurchaseOrder }> => apiCall(`/purchase-orders/${id}/cancel`, { method: 'POST' }, true),
};

// ============================================
// Staff API
// ============================================

export const staff = {
  getAll: async (): Promise<Staff[]> => {
    return apiCall('/staff', {}, true);
  },

  getById: async (id: string): Promise<Staff> => {
    return apiCall(`/staff/${id}`, {}, true);
  },

  getInvites: async (): Promise<{
    id: string;
    name: string;
    email: string;
    role: string;
    accepted: boolean;
  }[]> => {
    return apiCall('/staff/invites', {}, true);
  },

  invite: async (data: { email: string; roleId: string }): Promise<{
    message: string;
    user: User;
    tempPassword: string | null;
    isNewUser: boolean;
  }> => {
    return apiCall('/staff/invites', {
      method: 'POST',
      body: JSON.stringify(data),
    }, true);
  },

  updateRole: async (id: string, roleId: string): Promise<{ message: string }> => {
    return apiCall(`/staff/${id}/role`, {
      method: 'PUT',
      body: JSON.stringify({ roleId }),
    }, true);
  },

  remove: async (id: string): Promise<{ message: string }> => {
    return apiCall(`/staff/${id}`, {
      method: 'DELETE',
    }, true);
  },
};

// ============================================
// Roles & Permissions API
// ============================================

export const roles = {
  getAll: async (): Promise<Role[]> => {
    return apiCall('/roles', {}, true);
  },

  getPermissions: async (): Promise<{ all: Permission[]; byCategory: Record<string, Permission[]> }> => {
    return apiCall('/roles/permissions', {}, true);
  },

  create: async (data: {
    name: string;
    description?: string;
    permissionIds: string[];
  }): Promise<Role> => {
    return apiCall('/roles', {
      method: 'POST',
      body: JSON.stringify(data),
    }, true);
  },

  update: async (id: string, data: {
    name?: string;
    description?: string;
    permissionIds?: string[];
  }): Promise<Role> => {
    return apiCall(`/roles/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }, true);
  },

  delete: async (id: string): Promise<void> => {
    return apiCall(`/roles/${id}`, {
      method: 'DELETE',
    }, true);
  },
};

// Export current shop and permissions helpers
export const permissions = {
  check: (permission: string): boolean => {
    if (typeof window === 'undefined') return false;
    const shops = JSON.parse(localStorage.getItem('user_shops') || '[]') as Shop[];
    const currentShop = shops.find(s => s.id === currentShopId);
    return currentShop?.permissions?.includes(permission) || false;
  },

  checkAny: (permissionsList: string[]): boolean => {
    if (typeof window === 'undefined') return false;
    const shops = JSON.parse(localStorage.getItem('user_shops') || '[]') as Shop[];
    const currentShop = shops.find(s => s.id === currentShopId);
    return permissionsList.some(p => currentShop?.permissions?.includes(p)) || false;
  },

  getCurrentPermissions: (): string[] => {
    if (typeof window === 'undefined') return [];
    const shops = JSON.parse(localStorage.getItem('user_shops') || '[]') as Shop[];
    const currentShop = shops.find(s => s.id === currentShopId);
    return currentShop?.permissions || [];
  },

  isOwner: (): boolean => {
    if (typeof window === 'undefined') return false;
    const shops = JSON.parse(localStorage.getItem('user_shops') || '[]') as Shop[];
    const currentShop = shops.find(s => s.id === currentShopId);
    return currentShop?.role === 'owner';
  },
};

// ============================================
// AI API
// ============================================

export interface AIPredictions {
  predictions: string;
  trends: string;
  recommendations: string[];
}

export interface AIBusinessSummary {
  summary: string;
  highlights: string[];
  insights: string;
}

export interface AIRestockingSuggestions {
  urgentRestocks: Array<{
    productName: string;
    currentStock: number;
    reason: string;
  }>;
  recommendations: string[];
  insights: string;
}

// New AI Types
export interface AIRiskReport {
  staffRisks: Array<{
    staffId: string;
    staffName: string;
    riskScore: number;
    reasons: string[];
  }>;
  suspiciousTransactions: Array<{
    saleId: string;
    orderId: string;
    type: string;
    amount: number;
    staffName: string;
    reason: string;
  }>;
  inventoryWarnings: Array<{
    productId: string;
    productName: string;
    type: string;
    currentStock: number;
    details: string;
  }>;
  overallRiskLevel: 'low' | 'medium' | 'high';
  summary: string;
  analyzedPeriod: string;
  generatedAt: string;
}

export interface AIMarketingMessage {
  whatsappPromo: string;
  recommendedDiscount: string;
  suggestedBundle: string;
  marketingActions: string[];
  slowMovingItems: Array<{
    name: string;
    stock: number;
    suggestion: string;
  }>;
  topPerformers: Array<{
    name: string;
    soldCount: number;
  }>;
  generatedAt: string;
}

export interface AIDailyBriefing {
  headline: string;
  briefingText: string;
  riskAlerts: string[];
  recommendedActions: string[];
  whatsappPromo: string;
  metrics: {
    totalSales: number;
    totalRevenue: number;
    avgOrderValue: number;
    topProduct: string | null;
    lowStockCount: number;
  };
  comparison: {
    vsYesterday: string;
    trend: 'up' | 'down' | 'stable';
  };
  generatedAt: string;
}

// Unified AI Insights (combines predictions, summary, restocking)
export interface AIUnifiedInsights {
  predictions: AIPredictions;
  summary: AIBusinessSummary;
  restocking: AIRestockingSuggestions;
  generatedAt: string;
}

export const ai = {
  // Existing endpoints (now unified on backend)
  getSalesPredictions: async (): Promise<AIPredictions> => {
    return apiCall('/ai/predictions', {}, true);
  },

  getBusinessSummary: async (period: 'daily' | 'monthly' = 'daily'): Promise<AIBusinessSummary> => {
    return apiCall(`/ai/summary?period=${period}`, {}, true);
  },

  getRestockingSuggestions: async (): Promise<AIRestockingSuggestions> => {
    return apiCall('/ai/restocking', {}, true);
  },

  // NEW: Get all insights in one call (unified endpoint for efficiency)
  getUnifiedInsights: async (): Promise<AIUnifiedInsights> => {
    // Fetch all three in parallel - backend now uses shared cache
    const [predictions, summary, restocking] = await Promise.all([
      apiCall<AIPredictions>('/ai/predictions', {}, true),
      apiCall<AIBusinessSummary>('/ai/summary?period=daily', {}, true),
      apiCall<AIRestockingSuggestions>('/ai/restocking', {}, true),
    ]);
    return {
      predictions,
      summary,
      restocking,
      generatedAt: new Date().toISOString(),
    };
  },

  // NEW: Risk Report
  getRiskReport: async (shopId?: string): Promise<AIRiskReport> => {
    const id = shopId || currentShopId;
    const response = await apiCall<{ success: boolean; data: AIRiskReport }>(`/shops/${id}/risk-report`, {}, true);
    return response.data;
  },

  // NEW: Marketing Message
  getMarketingMessage: async (shopId?: string): Promise<AIMarketingMessage> => {
    const id = shopId || currentShopId;
    const response = await apiCall<{ success: boolean; data: AIMarketingMessage }>(`/shops/${id}/marketing-message`, { method: 'POST' }, true);
    return response.data;
  },

  // NEW: Daily Briefing
  getDailyBriefing: async (shopId?: string): Promise<AIDailyBriefing> => {
    const id = shopId || currentShopId;
    const response = await apiCall<{ success: boolean; data: AIDailyBriefing }>(`/shops/${id}/briefing`, { method: 'POST' }, true);
    return response.data;
  },

  // Shop assistant natural-language Q&A
  askAssistant: async (
    question: string,
    history?: { role: 'user' | 'assistant'; content: string }[],
    shopId?: string
  ): Promise<{ answer: string; snapshotAt: string }> => {
    const id = shopId || currentShopId;
    const response = await apiCall<{ success: boolean; answer: string; snapshotAt: string }>(
      `/ai/assistant`,
      { method: 'POST', body: JSON.stringify({ shopId: id, question, history }) },
      true
    );
    return { answer: response.answer, snapshotAt: response.snapshotAt };
  },
};

// ============================================
// Branches / Multi-location API
// ============================================

export interface Branch {
  id: string;
  name: string;
  branchLabel?: string | null;
  address?: string | null;
  createdAt: string;
  _count: { products: number; sales: number };
}

export interface ConsolidatedReportRow {
  shopId: string;
  name: string;
  branchLabel?: string | null;
  isHQ: boolean;
  revenue30d: number;
  sales30d: number;
  productCount: number;
  outstandingBalance: number;
}

export interface StockTransfer {
  id: string;
  fromShopId: string;
  toShopId: string;
  status: 'pending' | 'completed' | 'cancelled';
  notes?: string | null;
  createdAt: string;
  completedAt?: string | null;
  fromShop: { id: string; name: string; branchLabel?: string | null };
  toShop: { id: string; name: string; branchLabel?: string | null };
  items: { id: string; fromProductId: string; toProductId?: string | null; quantity: number }[];
}

export const branchesApi = {
  list: async (): Promise<{ rootShopId: string; branches: Branch[] }> => {
    const res = await apiCall<{ success: boolean; rootShopId: string; branches: Branch[] }>(
      '/branches',
      {},
      true
    );
    return { rootShopId: res.rootShopId, branches: res.branches };
  },

  create: async (args: { name: string; branchLabel?: string; address?: string }): Promise<{ branchId: string; clonedProducts: number }> => {
    const res = await apiCall<{ success: boolean; branchId: string; clonedProducts: number }>(
      '/branches',
      { method: 'POST', body: JSON.stringify(args) },
      true
    );
    return { branchId: res.branchId, clonedProducts: res.clonedProducts };
  },

  syncPrices: async (branchId: string): Promise<{ updated: number }> => {
    const res = await apiCall<{ success: boolean; updated: number }>(
      `/branches/${branchId}`,
      { method: 'POST', body: JSON.stringify({ action: 'sync-prices' }) },
      true
    );
    return { updated: res.updated };
  },

  consolidated: async (): Promise<{ rootShopId: string; perShop: ConsolidatedReportRow[]; totals: { revenue30d: number; sales30d: number; outstandingBalance: number } }> => {
    const res = await apiCall<{
      success: boolean;
      rootShopId: string;
      perShop: ConsolidatedReportRow[];
      totals: { revenue30d: number; sales30d: number; outstandingBalance: number };
    }>('/branches/consolidated', {}, true);
    return { rootShopId: res.rootShopId, perShop: res.perShop, totals: res.totals };
  },
};

export const stockTransfersApi = {
  list: async (): Promise<StockTransfer[]> => {
    const res = await apiCall<{ success: boolean; transfers: StockTransfer[] }>(
      '/stock-transfers',
      {},
      true
    );
    return res.transfers;
  },

  create: async (args: {
    toShopId: string;
    items: { fromProductId: string; quantity: number }[];
    notes?: string;
  }): Promise<string> => {
    const res = await apiCall<{ success: boolean; transferId: string }>(
      '/stock-transfers',
      { method: 'POST', body: JSON.stringify(args) },
      true
    );
    return res.transferId;
  },

  complete: async (transferId: string): Promise<void> => {
    await apiCall(`/stock-transfers/${transferId}`, {
      method: 'POST',
      body: JSON.stringify({ action: 'complete' }),
    }, true);
  },

  cancel: async (transferId: string): Promise<void> => {
    await apiCall(`/stock-transfers/${transferId}`, {
      method: 'POST',
      body: JSON.stringify({ action: 'cancel' }),
    }, true);
  },
};

// ============================================
// Notifications API
// ============================================

export interface Notification {
  id: string;
  shopId: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  data?: any;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationsResponse {
  notifications: Notification[];
  unreadCount: number;
}

export const notifications = {
  getAll: async (limit = 20, unreadOnly = false): Promise<NotificationsResponse> => {
    return apiCall(`/notifications?limit=${limit}&unreadOnly=${unreadOnly}`, {}, true);
  },

  markAsRead: async (notificationId: string): Promise<void> => {
    return apiCall(`/notifications/${notificationId}/read`, {
      method: 'PUT',
    }, true);
  },

  markAllAsRead: async (): Promise<void> => {
    return apiCall('/notifications/read-all', {
      method: 'PUT',
      body: JSON.stringify({ all: true }),
    }, true);
  },

  delete: async (notificationId: string): Promise<void> => {
    return apiCall(`/notifications/${notificationId}`, {
      method: 'DELETE',
    }, true);
  },
};

// ============================================
// Customers API
// ============================================

export interface Customer {
  id: string;
  shopId: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  totalSpent: number;
  visitCount: number;
  lastVisit?: string | null;
  notes?: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  loyaltyPoint?: LoyaltyPoint;
  _count?: {
    sales: number;
  };
}

export interface LoyaltyPoint {
  id: string;
  customerId: string;
  points: number;
  tier: string;
  updatedAt: string;
}

export interface CustomerStats {
  totalCustomers: number;
  newCustomersThisMonth: number;
  topCustomers: Customer[];
  avgCustomerValue: number;
  loyaltyTierDistribution: Array<{
    tier: string;
    _count: {
      tier: number;
    };
  }>;
}

export const customers = {
  getAll: async (params?: {
    search?: string;
    tag?: string;
    sortBy?: string;
    sortOrder?: string;
  }): Promise<{ customers: Customer[] }> => {
    const queryParams = new URLSearchParams();
    if (params?.search) queryParams.append('search', params.search);
    if (params?.tag) queryParams.append('tag', params.tag);
    if (params?.sortBy) queryParams.append('sortBy', params.sortBy);
    if (params?.sortOrder) queryParams.append('sortOrder', params.sortOrder);

    const query = queryParams.toString();
    return apiCall(`/customers${query ? `?${query}` : ''}`, {}, true);
  },

  getById: async (id: string): Promise<{ customer: Customer }> => {
    return apiCall(`/customers/${id}`, {}, true);
  },

  create: async (data: {
    name: string;
    email?: string;
    phone?: string;
    address?: string;
    notes?: string;
    tags?: string[];
  }): Promise<{ customer: Customer }> => {
    return apiCall('/customers', {
      method: 'POST',
      body: JSON.stringify(data),
    }, true);
  },

  update: async (id: string, data: {
    name?: string;
    email?: string;
    phone?: string;
    address?: string;
    notes?: string;
    tags?: string[];
  }): Promise<{ customer: Customer }> => {
    return apiCall(`/customers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }, true);
  },

  delete: async (id: string): Promise<{ message: string }> => {
    return apiCall(`/customers/${id}`, {
      method: 'DELETE',
    }, true);
  },

  getStats: async (): Promise<CustomerStats> => {
    return apiCall('/customers/stats', {}, true);
  },
};

// ============================================
// Suppliers API
// ============================================

export interface Supplier {
  id: string;
  shopId: string;
  name: string;
  contactPerson?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  notes?: string | null;
  totalOrders: number;
  totalSpent: number;
  lastOrder?: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: {
    products: number;
  };
}

export interface SupplierStats {
  totalSuppliers: number;
  activeSuppliers: number;
  totalProducts: number;
  topSuppliers: Array<{
    id: string;
    name: string;
    productCount: number;
    totalSpent: number;
  }>;
}

export const suppliers = {
  getAll: async (params?: {
    search?: string;
    sortBy?: string;
    sortOrder?: string;
  }): Promise<{ suppliers: Supplier[] }> => {
    const queryParams = new URLSearchParams();
    if (params?.search) queryParams.append('search', params.search);
    if (params?.sortBy) queryParams.append('sortBy', params.sortBy);
    if (params?.sortOrder) queryParams.append('sortOrder', params.sortOrder);

    const query = queryParams.toString();
    return apiCall(`/suppliers${query ? `?${query}` : ''}`, {}, true);
  },

  getById: async (id: string): Promise<{ supplier: Supplier }> => {
    return apiCall(`/suppliers/${id}`, {}, true);
  },

  create: async (data: {
    name: string;
    contactPerson?: string;
    email?: string;
    phone?: string;
    address?: string;
    notes?: string;
  }): Promise<{ supplier: Supplier }> => {
    return apiCall('/suppliers', {
      method: 'POST',
      body: JSON.stringify(data),
    }, true);
  },

  update: async (id: string, data: {
    name?: string;
    contactPerson?: string;
    email?: string;
    phone?: string;
    address?: string;
    notes?: string;
  }): Promise<{ supplier: Supplier }> => {
    return apiCall(`/suppliers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }, true);
  },

  delete: async (id: string): Promise<{ message: string }> => {
    return apiCall(`/suppliers/${id}`, {
      method: 'DELETE',
    }, true);
  },

  getStats: async (): Promise<SupplierStats> => {
    return apiCall('/suppliers/stats', {}, true);
  },
};

// ============================================
// Reports API
// ============================================

export const reports = {
  getStats: async (): Promise<{
    revenue: number;
    profit: number;
    salesCount: number;
    revenueChange: number;
    profitChange: number;
    salesChange: number;
  }> => {
    return apiCall('/reports/stats', {}, true);
  },
};

// ============================================
// Loyalty API
// ============================================

export interface LoyaltySettings {
  enabled: boolean;
  pointsPerNaira: number;
  nairaPerPoint: number;
  silverThreshold: number;
  goldThreshold: number;
  platinumThreshold: number;
}

export interface LoyaltyOverview {
  settings: LoyaltySettings;
  totalMembers: number;
  totalActivePoints: number;
  tierDistribution: Array<{ tier: string; count: number }>;
  topMembers: Array<{
    id: string;
    name: string;
    points: number;
    tier: string;
    totalSpent: number;
  }>;
}

export const loyalty = {
  getOverview: async (): Promise<LoyaltyOverview> => {
    return apiCall('/loyalty/overview', {}, true);
  },

  updateSettings: async (
    shopId: string,
    data: Partial<{
      loyaltyEnabled: boolean;
      loyaltyPointsPerNaira: number;
      loyaltyNairaPerPoint: number;
      loyaltySilverThreshold: number;
      loyaltyGoldThreshold: number;
      loyaltyPlatinumThreshold: number;
    }>
  ): Promise<{ shop: any }> => {
    return apiCall(`/shops/${shopId}/settings`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }, true);
  },

  adjustPoints: async (
    customerId: string,
    delta: number,
    reason?: string
  ): Promise<{ points: number; tier: string }> => {
    return apiCall(`/customers/${customerId}/loyalty`, {
      method: 'POST',
      body: JSON.stringify({ delta, reason }),
    }, true);
  },
};

export interface Expense {
  id: string;
  shopId: string;
  category: string;
  amount: string | number;
  paymentMethod?: 'cash' | 'bank_transfer' | 'card';
  reference?: string | null;
  reconciledAt?: string | null;
  note?: string | null;
  attachmentUrl?: string | null;
  paidBy?: string | null;
  expenseDate: string;
  createdAt: string;
  paidByUser?: { id: string; name: string; email: string } | null;
}

export const expenses = {
  getAll: async (params?: {
    from?: string;
    to?: string;
    category?: string;
    paymentMethod?: string;
    limit?: number;
  }): Promise<{ expenses: Expense[]; total: number; cashTotal?: number; bankTotal?: number; cardTotal?: number }> => {
    const query = new URLSearchParams();
    if (params?.from) query.set('from', params.from);
    if (params?.to) query.set('to', params.to);
    if (params?.category) query.set('category', params.category);
    if (params?.paymentMethod) query.set('paymentMethod', params.paymentMethod);
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return apiCall(`/expenses${qs ? `?${qs}` : ''}`, {}, true);
  },
  create: async (data: {
    category: string;
    amount: number;
    paymentMethod?: 'cash' | 'bank_transfer' | 'card';
    reference?: string;
    note?: string;
    attachmentUrl?: string;
    paidBy?: string;
    expenseDate?: string;
  }): Promise<Expense> => {
    return apiCall('/expenses', {
      method: 'POST',
      body: JSON.stringify(data),
    }, true);
  },
  update: async (id: string, data: {
    category?: string;
    amount?: number;
    note?: string;
    attachmentUrl?: string;
    expenseDate?: string;
  }): Promise<Expense> => {
    return apiCall(`/expenses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }, true);
  },
  delete: async (id: string): Promise<{ success: boolean }> => {
    return apiCall(`/expenses/${id}`, { method: 'DELETE' }, true);
  },
};

export const api = {
  auth,
  shops,
  products,
  sales,
  staff,
  roles,
  permissions,
  ai,
  notifications,
  customers,
  suppliers,
  reports,
  loyalty,
  branches: branchesApi,
  stockTransfers: stockTransfersApi,
  expenses,
  purchaseOrders,
};

export default api;
