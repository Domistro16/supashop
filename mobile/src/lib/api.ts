import { getApiBaseUrl } from '@/lib/config';

export { formatCompactNumber, formatCurrency, formatCurrencyExact } from '@/lib/format';

export interface User {
  id: string;
  email: string;
  name: string;
}

export interface Shop {
  id: string;
  name: string;
  address?: string | null;
  target?: number | string | null;
  transferBankName?: string | null;
  transferAccountName?: string | null;
  transferAccountNumber?: string | null;
  role: string;
  permissions: string[];
  joinedAt?: string;
  onboardingCompleted?: boolean;
  isOwner?: boolean;
  owner?: User;
  isStorefrontEnabled?: boolean;
  heroTitle?: string | null;
  heroSubtitle?: string | null;
  primaryColor?: string | null;
}

export interface AuthResponse {
  user: User;
  token: string;
  refreshToken?: string;
  shops: Shop[];
}

export interface Product {
  id: string;
  name: string;
  stock: number;
  price: string | number;
  costPrice?: string | number | null;
  categoryName?: string | null;
  supplierId?: string | null;
  supplier?: { id: string; name: string } | null;
  barcode?: string | null;
  packSize?: number | null;
  packName?: string | null;
  packPrice?: string | number | null;
  units?: ProductUnit[];
  isFeatured?: boolean;
  createdAt: string;
  updatedAt: string;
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
  price: string | number;
  unitMode?: 'piece' | 'pack' | null;
  packQuantity?: number | null;
  packSize?: number | null;
  packName?: string | null;
  packPrice?: string | number | null;
  discountPercent?: number | null;
  product?: { id: string; name: string; costPrice?: string | number | null };
}

export interface Installment {
  id: string;
  saleId: string;
  amount: string | number;
  paymentMethod: 'cash' | 'bank_transfer' | 'card';
  bankName?: string | null;
  accountNumber?: string | null;
  proofOfPayment?: string | null;
  notes?: string | null;
  createdAt: string;
}

export interface Sale {
  id: string;
  orderId: string;
  totalAmount: string | number;
  createdAt: string;
  staff?: User;
  customer?: { id: string; name: string; phone?: string | null; email?: string | null } | null;
  saleItems?: SaleItem[];
  paymentType?: 'full' | 'installment' | 'credit';
  paymentMethod?: 'cash' | 'bank_transfer' | 'card';
  bankName?: string | null;
  accountNumber?: string | null;
  amountPaid?: string | number | null;
  outstandingBalance?: string | number | null;
  paymentStatus?: 'completed' | 'pending' | string | null;
  installments?: Installment[];
  proofOfPayment?: string | null;
  isOnlineOrder?: boolean;
  orderStatus?: string | null;
  customerNote?: string | null;
  creditDueDate?: string | null;
  deliveryAddress?: string | null;
  deliveryFee?: string | number | null;
  deliveryRecipient?: string | null;
  riderName?: string | null;
  dispatchedAt?: string | null;
  deliveredAt?: string | null;
  proofOfDelivery?: string | null;
}

export interface Customer {
  id: string;
  shopId: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  totalSpent: string | number;
  visitCount: number;
  lastVisit?: string | null;
  notes?: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  loyaltyPoint?: { id: string; points: number; tier: string; updatedAt: string } | null;
  creditApproved?: boolean;
  creditLimit?: string | number;
  creditDueDays?: number;
  priceListId?: string | null;
  _count?: { sales: number };
}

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
  totalSpent: string | number;
  lastOrder?: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: { products: number };
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: string;
  roleId: string;
  joinedAt: string;
}

export interface Permission {
  id: string;
  name: string;
  description?: string | null;
  category: string;
}

export interface Role {
  id: string;
  name: string;
  description?: string | null;
  isSystem: boolean;
  permissions: Permission[];
  staffCount?: number;
}

export interface NotificationItem {
  id: string;
  shopId: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  data?: unknown;
  isRead: boolean;
  createdAt: string;
}

export interface AiCashierDraft {
  lines: Array<{ productId: string; quantity: number; discountPercent: number }>;
  customerId?: string;
  paymentType: 'full' | 'installment';
  paymentMethod: 'cash' | 'bank_transfer' | 'card';
  transferNotes?: string;
  installments: Array<{ amount: number; paymentMethod: 'cash' | 'bank_transfer' | 'card'; notes?: string }>;
  confidence: number;
  clarifications: string[];
}

export interface DailyReconciliation {
  date: string;
  metrics: { salesTotal: number; cashReceived: number; bankReceived: number; cardReceived: number; expenseTotal: number; expectedCash: number; countedCash?: number; cashVariance?: number; outstandingBalance: number; bankProofsMissing: number };
  inventoryChecks: Array<{ productId: string; name: string; systemStock: number; todaySold: number; actualStock?: number; variance?: number }>;
  flags: Array<{ severity: 'success' | 'info' | 'warning' | 'danger'; title: string; detail: string }>;
  aiSummary: string;
  actionItems: string[];
  limitations: string[];
}

export interface Expense {
  id: string;
  shopId: string;
  category: string;
  amount: string | number;
  note?: string | null;
  attachmentUrl?: string | null;
  paidBy?: string | null;
  expenseDate: string;
  createdAt: string;
  paidByUser?: User | null;
}

export interface Branch {
  id: string;
  name: string;
  branchLabel?: string | null;
  address?: string | null;
  createdAt: string;
  _count: { products: number; sales: number };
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

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  shopId: string;
  status: string;
  totalAmount: string | number;
  notes?: string | null;
  createdAt: string;
  supplier?: { id: string; name: string; email?: string | null };
  items?: Array<{ id: string; productId: string; quantityOrdered: number; quantityReceived?: number; unitCost: string | number; product?: { id: string; name: string } }>;
}

export interface SaleReturn {
  id: string; saleId: string; shopId: string; status: string; reason: string; refundTotal: string | number; createdAt: string;
  sale?: { orderId: string; customer?: { name: string } | null };
  items: Array<{ id: string; productId: string; quantity: number; restockable: boolean; product?: { name: string } }>;
}

export interface StockAdjustment {
  id: string; productId: string; quantityDelta: number; reason: string; status: string; notes?: string | null; createdAt: string;
  product?: { name: string };
}

export interface StorefrontCatalog {
  id: string;
  name: string;
  address?: string | null;
  heroTitle?: string | null;
  heroSubtitle?: string | null;
  primaryColor?: string | null;
  isStorefrontEnabled?: boolean;
  transferBankName?: string | null;
  transferAccountName?: string | null;
  transferAccountNumber?: string | null;
  supportsBankTransfer: boolean;
  productCount?: number;
  categories?: string[];
  products?: Product[];
  featuredProducts?: Product[];
}

export interface CustomerSession {
  token: string;
  customerId: string;
  customer: { id: string; name: string; email?: string | null; phone?: string | null; shopId?: string };
}

export class ApiError extends Error {
  constructor(message: string, public readonly status?: number, public readonly payload?: unknown) {
    super(message);
    this.name = 'ApiError';
  }
}

export type ApiSession = {
  accessToken?: string;
  refreshToken?: string;
  shopId?: string;
};

type RequestOptions = {
  auth?: boolean;
  shop?: boolean;
  mobile?: boolean;
  retry?: boolean;
};

class SupaShopApiClient {
  private session: ApiSession = {};
  private onTokenRefresh?: (tokens: Required<Pick<ApiSession, 'accessToken' | 'refreshToken'>>) => Promise<void> | void;
  private refreshPromise: Promise<void> | null = null;

  setSession(session: ApiSession, onTokenRefresh?: (tokens: Required<Pick<ApiSession, 'accessToken' | 'refreshToken'>>) => Promise<void> | void) {
    this.session = session;
    this.onTokenRefresh = onTokenRefresh;
  }

  updateShop(shopId?: string) {
    this.session = { ...this.session, shopId };
  }

  clearSession() {
    this.session = {};
    this.onTokenRefresh = undefined;
  }

  getSession() {
    return this.session;
  }

  async request<T>(path: string, init: RequestInit = {}, options: RequestOptions = {}): Promise<T> {
    const response = await this.fetch(path, init, options);

    if (response.status === 401 && options.auth !== false && options.retry !== false && this.session.refreshToken) {
      try {
        await this.refresh();
        return this.request<T>(path, init, { ...options, retry: false });
      } catch {
        // Preserve the original API error below so callers can route to sign-in.
      }
    }

    if (!response.ok) {
      throw await this.toError(response);
    }

    if (response.status === 204) return {} as T;
    const text = await response.text();
    if (!text) return {} as T;
    try {
      return JSON.parse(text) as T;
    } catch {
      return text as T;
    }
  }

  private async fetch(path: string, init: RequestInit, options: RequestOptions): Promise<Response> {
    const headers = new Headers(init.headers);
    const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;

    if (!isFormData && init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    headers.set('Accept', 'application/json');

    if (options.auth !== false && this.session.accessToken) {
      headers.set('Authorization', `Bearer ${this.session.accessToken}`);
    }
    if (options.shop && this.session.shopId) {
      headers.set('x-shop-id', this.session.shopId);
    }
    if (options.mobile) {
      headers.set('X-SupaShop-Client', 'mobile');
    }
    if (path === '/auth/logout' && this.session.refreshToken) {
      headers.set('X-Refresh-Token', this.session.refreshToken);
    }

    return fetch(`${getApiBaseUrl()}${path}`, { ...init, headers });
  }

  private async refresh() {
    if (this.refreshPromise) return this.refreshPromise;
    this.refreshPromise = (async () => {
      if (!this.session.refreshToken) throw new ApiError('Your session has expired.', 401);

      const response = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-SupaShop-Client': 'mobile',
          'X-Refresh-Token': this.session.refreshToken,
        },
        body: JSON.stringify({ refreshToken: this.session.refreshToken }),
      });

      if (!response.ok) throw await this.toError(response);
      const refreshed = (await response.json()) as { token: string; refreshToken?: string };
      if (!refreshed.token || !refreshed.refreshToken) {
        throw new ApiError('The server did not return a mobile refresh token.', 401);
      }

      const tokens = { accessToken: refreshed.token, refreshToken: refreshed.refreshToken };
      this.session = { ...this.session, ...tokens };
      await this.onTokenRefresh?.(tokens);
    })().finally(() => {
      this.refreshPromise = null;
    });
    return this.refreshPromise;
  }

  private async toError(response: Response) {
    const raw = await response.text();
    let payload: unknown = raw;
    try {
      payload = raw ? JSON.parse(raw) : undefined;
    } catch {
      // A non-JSON response is still surfaced as an actionable API error.
    }
    const message = typeof payload === 'object' && payload && 'error' in payload
      ? String((payload as { error?: unknown }).error || `Request failed (${response.status})`)
      : raw || `Request failed (${response.status})`;
    return new ApiError(message, response.status, payload);
  }
}

export const apiClient = new SupaShopApiClient();

const json = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });
const query = (params: Record<string, string | number | boolean | undefined | null>) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  });
  const value = search.toString();
  return value ? `?${value}` : '';
};

export const api = {
  auth: {
    signIn: (email: string, password: string) => apiClient.request<AuthResponse>('/auth/signin', json({ email, password }), { auth: false, mobile: true }),
    signUp: (data: { email: string; password: string; firstName: string; lastName: string; shopName: string; shopAddress?: string; heroTitle?: string; heroSubtitle?: string; primaryColor?: string }) =>
      apiClient.request<AuthResponse>('/auth/signup', json(data), { auth: false, mobile: true }),
    getMe: () => apiClient.request<{ user: User; shops: Shop[] }>('/auth/me'),
    updateProfile: (name: string) => apiClient.request<{ user: User }>('/auth/profile', { method: 'PUT', body: JSON.stringify({ name }) }),
    changePassword: (currentPassword: string, newPassword: string) => apiClient.request<{ message: string }>('/auth/change-password', json({ currentPassword, newPassword }), { shop: true }),
    signOut: () => apiClient.request<{ message: string }>('/auth/logout', { method: 'POST' }, { auth: false, mobile: true, retry: false }),
  },
  shops: {
    getCurrent: () => apiClient.request<Shop>('/shops', {}, { shop: true }),
    getMyShops: () => apiClient.request<Shop[]>('/shops/my-shops'),
    update: (data: Partial<Pick<Shop, 'name' | 'address' | 'target'>>) => apiClient.request<Shop>('/shops', { method: 'PUT', body: JSON.stringify(data) }, { shop: true }),
    details: (id: string) => apiClient.request<Shop>(`/shops/${id}`),
    updateSettings: (id: string, data: Record<string, unknown>) => apiClient.request<{ shop: Shop }>(`/shops/${id}/settings`, { method: 'PUT', body: JSON.stringify(data) }, { shop: true }),
  },
  products: {
    getAll: () => apiClient.request<Product[]>('/products', {}, { shop: true }),
    getById: (id: string) => apiClient.request<Product>(`/products/${id}`, {}, { shop: true }),
    create: (data: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => apiClient.request<Product>('/products', json(data), { shop: true }),
    update: (id: string, data: Partial<Product>) => apiClient.request<Product>(`/products/${id}`, { method: 'PUT', body: JSON.stringify(data) }, { shop: true }),
    remove: (id: string) => apiClient.request<void>(`/products/${id}`, { method: 'DELETE' }, { shop: true }),
    categories: () => apiClient.request<string[]>('/products/categories', {}, { shop: true }),
    byBarcode: (code: string) => apiClient.request<Product>(`/products/barcode/${encodeURIComponent(code)}`, {}, { shop: true }),
    setFeatured: (id: string, isFeatured: boolean) => apiClient.request<{ product: Product }>(`/products/${id}/featured`, { method: 'PUT', body: JSON.stringify({ isFeatured }) }),
  },
  catalogueImport: {
    map: (headers: string[], rows: string[][]) => apiClient.request<{ mapping: Record<string, string> }>('/catalogue-import/map', json({ headers, rows }), { shop: true }),
  },
  sales: {
    getAll: () => apiClient.request<Sale[]>('/sales', {}, { shop: true }),
    getById: (id: string) => apiClient.request<Sale>(`/sales/${id}`, {}, { shop: true }),
    create: (data: { items: Array<{ productId: string; quantity: number; price: number; discountPercent?: number; unitMode?: 'piece' | 'pack'; packQuantity?: number; packSize?: number; packName?: string | null; packPrice?: number | null; productUnitId?: string; unitQuantity?: number }>; totalAmount: number; customerId?: string; paymentType?: 'full' | 'installment' | 'credit'; paymentMethod?: 'cash' | 'bank_transfer' | 'card'; bankName?: string; accountNumber?: string; amountPaid?: number; notes?: string; creditDueDate?: string; installments?: Array<{ amount: number; paymentMethod: 'cash' | 'bank_transfer' | 'card'; bankName?: string; accountNumber?: string; notes?: string }>; pointsRedeemed?: number }) => apiClient.request<Sale>('/sales', json(data), { shop: true }),
    items: (id: string) => apiClient.request<SaleItem[]>(`/sales/${id}/items`, {}, { shop: true }),
    installments: (id: string) => apiClient.request<Installment[]>(`/sales/${id}/installments`, {}, { shop: true }),
    recentItems: (limit = 10) => apiClient.request<SaleItem[]>(`/sales/recent-items?limit=${limit}`, {}, { shop: true }),
    updatePayment: (id: string, data: { amountPaid: number; paymentMethod?: 'cash' | 'bank_transfer' | 'card'; notes?: string; proofOfPayment?: string }) => apiClient.request<Sale>(`/sales/${id}/payment`, { method: 'PUT', body: JSON.stringify(data) }, { shop: true }),
  },
  customers: {
    getAll: (params: { search?: string; tag?: string; sortBy?: string; sortOrder?: string } = {}) => apiClient.request<{ customers: Customer[] }>(`/customers${query(params)}`, {}, { shop: true }),
    stats: () => apiClient.request<{ totalCustomers: number; newCustomersThisMonth: number; topCustomers: Customer[]; avgCustomerValue: number; loyaltyTierDistribution: Array<{ tier: string; _count: { tier: number } }> }>('/customers/stats', {}, { shop: true }),
    getById: (id: string) => apiClient.request<{ customer: Customer }>(`/customers/${id}`, {}, { shop: true }),
    create: (data: Partial<Customer> & Pick<Customer, 'name'>) => apiClient.request<{ customer: Customer }>('/customers', json(data), { shop: true }),
    update: (id: string, data: Partial<Customer>) => apiClient.request<{ customer: Customer }>(`/customers/${id}`, { method: 'PUT', body: JSON.stringify(data) }, { shop: true }),
    remove: (id: string) => apiClient.request<{ message: string }>(`/customers/${id}`, { method: 'DELETE' }, { shop: true }),
    adjustLoyalty: (id: string, delta: number, reason?: string) => apiClient.request<{ points: number; tier: string }>(`/customers/${id}/loyalty`, json({ delta, reason }), { shop: true }),
  },
  suppliers: {
    getAll: (params: { search?: string; sortBy?: string; sortOrder?: string } = {}) => apiClient.request<{ suppliers: Supplier[] }>(`/suppliers${query(params)}`, {}, { shop: true }),
    stats: () => apiClient.request<{ totalSuppliers: number; activeSuppliers: number; totalProducts: number; topSuppliers: Array<{ id: string; name: string; productCount: number; totalSpent: number }> }>('/suppliers/stats', {}, { shop: true }),
    getById: (id: string) => apiClient.request<{ supplier: Supplier }>(`/suppliers/${id}`, {}, { shop: true }),
    create: (data: Partial<Supplier> & Pick<Supplier, 'name'>) => apiClient.request<{ supplier: Supplier }>('/suppliers', json(data), { shop: true }),
    update: (id: string, data: Partial<Supplier>) => apiClient.request<{ supplier: Supplier }>(`/suppliers/${id}`, { method: 'PUT', body: JSON.stringify(data) }, { shop: true }),
    remove: (id: string) => apiClient.request<{ message: string }>(`/suppliers/${id}`, { method: 'DELETE' }, { shop: true }),
  },
  staff: {
    getAll: () => apiClient.request<StaffMember[]>('/staff', {}, { shop: true }),
    getInvites: () => apiClient.request<Array<{ id: string; name: string; email: string; role: string; accepted: boolean }>>('/staff/invites', {}, { shop: true }),
    invite: (email: string, roleId: string) => apiClient.request<{ message: string; user: User; tempPassword: string | null; isNewUser: boolean }>('/staff/invites', json({ email, roleId }), { shop: true }),
    updateRole: (id: string, roleId: string) => apiClient.request<{ message: string }>(`/staff/${id}/role`, { method: 'PUT', body: JSON.stringify({ roleId }) }, { shop: true }),
    remove: (id: string) => apiClient.request<{ message: string }>(`/staff/${id}`, { method: 'DELETE' }, { shop: true }),
  },
  roles: {
    getAll: () => apiClient.request<Role[]>('/roles', {}, { shop: true }),
    permissions: () => apiClient.request<{ all: Permission[]; byCategory: Record<string, Permission[]> }>('/roles/permissions'),
    create: (data: { name: string; description?: string; permissionIds: string[] }) => apiClient.request<Role>('/roles', json(data), { shop: true }),
    update: (id: string, data: { name?: string; description?: string; permissionIds?: string[] }) => apiClient.request<Role>(`/roles/${id}`, { method: 'PUT', body: JSON.stringify(data) }, { shop: true }),
    remove: (id: string) => apiClient.request<void>(`/roles/${id}`, { method: 'DELETE' }, { shop: true }),
  },
  reports: {
    stats: () => apiClient.request<{ revenue: number; profit: number; salesCount: number; revenueChange: number; profitChange: number; salesChange: number }>('/reports/stats', {}, { shop: true }),
  },
  ai: {
    predictions: () => apiClient.request<{ predictions: string; trends: string; recommendations: string[] }>('/ai/predictions', {}, { shop: true }),
    summary: (period: 'daily' | 'monthly' = 'daily') => apiClient.request<{ summary: string; highlights: string[]; insights: string }>(`/ai/summary?period=${period}`, {}, { shop: true }),
    restocking: () => apiClient.request<{ urgentRestocks: Array<{ productName: string; currentStock: number; reason: string }>; recommendations: string[]; insights: string }>('/ai/restocking', {}, { shop: true }),
    assistant: (shopId: string, question: string, history?: Array<{ role: 'user' | 'assistant'; content: string }>) => apiClient.request<{ answer: string; snapshotAt?: string }>('/ai/assistant', json({ shopId, question, history })),
    cashier: (instruction: string) => apiClient.request<{ success: boolean; draft: AiCashierDraft }>('/ai/cashier', json({ instruction }), { shop: true }),
    reconciliation: (data: { date?: string; countedCash?: number; stockCounts?: Array<{ productId: string; actualStock: number }> }) => apiClient.request<DailyReconciliation>('/ai/reconciliation', json(data), { shop: true }),
  },
  notifications: {
    getAll: (limit = 30, unreadOnly = false) => apiClient.request<{ notifications: NotificationItem[]; unreadCount: number }>(`/notifications?limit=${limit}&unreadOnly=${unreadOnly}`, {}, { shop: true }),
    markRead: (id: string) => apiClient.request<void>(`/notifications/${id}/read`, { method: 'PUT' }),
    markAllRead: () => apiClient.request<void>('/notifications/read-all', { method: 'PUT', body: JSON.stringify({ all: true }) }),
    remove: (id: string) => apiClient.request<void>(`/notifications/${id}`, { method: 'DELETE' }),
  },
  loyalty: {
    overview: () => apiClient.request<{ settings: { enabled: boolean; pointsPerNaira: number; nairaPerPoint: number; silverThreshold: number; goldThreshold: number; platinumThreshold: number }; totalMembers: number; totalActivePoints: number; tierDistribution: Array<{ tier: string; count: number }>; topMembers: Array<{ id: string; name: string; points: number; tier: string; totalSpent: number }> }>('/loyalty/overview', {}, { shop: true }),
  },
  expenses: {
    getAll: (params: { from?: string; to?: string; category?: string; limit?: number } = {}) => apiClient.request<{ expenses: Expense[]; total: number }>(`/expenses${query(params)}`, {}, { shop: true }),
    create: (data: { category: string; amount: number; note?: string; attachmentUrl?: string; paidBy?: string; expenseDate?: string }) => apiClient.request<Expense>('/expenses', json(data), { shop: true }),
    update: (id: string, data: Partial<Expense>) => apiClient.request<Expense>(`/expenses/${id}`, { method: 'PUT', body: JSON.stringify(data) }, { shop: true }),
    remove: (id: string) => apiClient.request<{ success: boolean }>(`/expenses/${id}`, { method: 'DELETE' }, { shop: true }),
  },
  branches: {
    list: () => apiClient.request<{ rootShopId: string; branches: Branch[] }>('/branches', {}, { shop: true }),
    create: (data: { name: string; branchLabel?: string; address?: string }) => apiClient.request<{ branchId: string; clonedProducts: number }>('/branches', json(data), { shop: true }),
    syncPrices: (id: string) => apiClient.request<{ updated: number }>(`/branches/${id}`, json({ action: 'sync-prices' })),
    consolidated: () => apiClient.request<{ rootShopId: string; perShop: Array<{ shopId: string; name: string; branchLabel?: string | null; isHQ: boolean; revenue30d: number; sales30d: number; productCount: number; outstandingBalance: number }>; totals: { revenue30d: number; sales30d: number; outstandingBalance: number } }>('/branches/consolidated', {}, { shop: true }),
  },
  stockTransfers: {
    list: () => apiClient.request<{ transfers?: StockTransfer[] } | StockTransfer[]>('/stock-transfers', {}, { shop: true }),
    create: (data: { toShopId: string; items: Array<{ fromProductId: string; quantity: number }>; notes?: string }) => apiClient.request<{ transferId: string }>('/stock-transfers', json(data), { shop: true }),
    complete: (id: string) => apiClient.request<void>(`/stock-transfers/${id}`, json({ action: 'complete' })),
    cancel: (id: string) => apiClient.request<void>(`/stock-transfers/${id}`, json({ action: 'cancel' })),
  },
  purchaseOrders: {
    list: (params: { status?: string; supplierId?: string } = {}) => apiClient.request<{ purchaseOrders: PurchaseOrder[] }>(`/purchase-orders${query(params)}`, {}, { shop: true }),
    create: (data: { supplierId: string; items: Array<{ productId: string; quantityOrdered: number; unitCost?: number }>; notes?: string }) => apiClient.request<{ purchaseOrder: PurchaseOrder }>('/purchase-orders', json(data), { shop: true }),
    update: (id: string, data: Record<string, unknown>) => apiClient.request<{ purchaseOrder: PurchaseOrder }>(`/purchase-orders/${id}`, { method: 'PUT', body: JSON.stringify(data) }, { shop: true }),
    send: (id: string) => apiClient.request<{ purchaseOrder: PurchaseOrder }>(`/purchase-orders/${id}/send`, { method: 'POST' }, { shop: true }),
    receive: (id: string, items?: Array<{ itemId: string; quantityReceived: number }>) => apiClient.request<{ purchaseOrder: PurchaseOrder }>(`/purchase-orders/${id}/receive`, json({ items }), { shop: true }),
    cancel: (id: string) => apiClient.request<{ purchaseOrder: PurchaseOrder }>(`/purchase-orders/${id}/cancel`, { method: 'POST' }, { shop: true }),
  },
  returns: {
    list: () => apiClient.request<{ returns: SaleReturn[] }>('/returns', {}, { shop: true }),
    create: (data: { saleId: string; reason: string; items: Array<{ productId: string; quantity: number; restockable?: boolean }> }) => apiClient.request<{ return: SaleReturn }>('/returns', json(data), { shop: true }),
    decide: (id: string, action: 'approve' | 'reject') => apiClient.request<{ return: SaleReturn }>(`/returns/${id}`, { method: 'PATCH', body: JSON.stringify({ action }) }, { shop: true }),
  },
  stockAdjustments: {
    list: () => apiClient.request<{ adjustments: StockAdjustment[] }>('/stock-adjustments', {}, { shop: true }),
    create: (data: { productId: string; quantityDelta: number; reason: string; notes?: string }) => apiClient.request<{ adjustment: StockAdjustment }>('/stock-adjustments', json(data), { shop: true }),
    decide: (id: string, action: 'approve' | 'reject') => apiClient.request<{ adjustment: StockAdjustment }>('/stock-adjustments', { method: 'PATCH', body: JSON.stringify({ id, action }) }, { shop: true }),
  },
  pos: {
    sync: (sales: Array<{ clientTempId: string; items: Array<{ productId: string; quantity: number; price: number; discountPercent?: number }>; totalAmount: number; customerId?: string; createdAt?: string }>) => apiClient.request<{ synced: Array<{ clientTempId: string; serverId: string; orderId: string; status: 'created' | 'existing' }>; errors: Array<{ clientTempId: string; error: string }> }>('/pos/sync', json({ sales }), { shop: true }),
  },
  storefront: {
    catalog: (shopName: string) => apiClient.request<StorefrontCatalog>(`/storefront/${encodeURIComponent(shopName)}`, {}, { auth: false }),
    customerSignIn: (email: string, password: string) => apiClient.request<CustomerSession>('/auth/customer/signin', json({ email, password }), { auth: false }),
    customerSignUp: (data: { name: string; email: string; phone: string; password: string; shopName: string }) => apiClient.request<{ success: boolean; customerId: string; message: string }>('/auth/customer/signup', json(data), { auth: false }),
    customerMe: (token: string) => apiClient.request<{ customer: CustomerSession['customer'] }>('/auth/customer/me', { headers: { Authorization: `Bearer ${token}` } }, { auth: false }),
    orders: (shopName: string, token: string) => apiClient.request<{ orders: Sale[] }>(`/customer/orders?shopName=${encodeURIComponent(shopName)}`, { headers: { Authorization: `Bearer ${token}` } }, { auth: false }),
    order: (shopName: string, orderId: string, token: string) => apiClient.request<{ order: Sale }>(`/customer/orders/${encodeURIComponent(orderId)}?shopName=${encodeURIComponent(shopName)}`, { headers: { Authorization: `Bearer ${token}` } }, { auth: false }),
    publicOrder: (shopName: string, orderId: string) => apiClient.request<{ order: Sale }>(`/storefront/${encodeURIComponent(shopName)}/order/${encodeURIComponent(orderId)}`, {}, { auth: false }),
    checkout: (data: { shopName: string; items: Array<{ productId: string; quantity: number; unitMode?: 'piece' | 'pack'; packQuantity?: number; productUnitId?: string; unitQuantity?: number }>; customerId?: string; customer?: { name: string; email?: string; phone: string }; note?: string; paymentType?: 'full' | 'installment'; paymentMethod?: 'cash' | 'bank_transfer' | 'card'; amountPaid?: number; deliveryFee?: number; deliveryAddress?: string; deliveryRecipient?: string }) => apiClient.request<{ success: boolean; orderId: string; paymentType?: string }>('/sales/online', json(data), { auth: false }),
    uploadProof: async (file: { uri: string; name: string; type: string }, orderId: string, installmentId?: string, token?: string) => {
      const form = new FormData();
      form.append('file', file as unknown as Blob);
      form.append('orderId', orderId);
      if (installmentId) form.append('installmentId', installmentId);
      return apiClient.request<{ success: boolean; url: string }>('/upload', { method: 'POST', body: form, headers: token ? { Authorization: `Bearer ${token}` } : undefined }, { auth: false });
    },
  },
};

export const formatDate = (value?: string | null, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? '—' : new Intl.DateTimeFormat('en-NG', options).format(date);
};
