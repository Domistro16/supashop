/**
 * Shop Data Client Helpers
 *
 * Convenience wrappers around '@/lib/api' for shop products, sales, staff, and dashboard stats.
 */

import api from './api';

// Legacy types (kept for compatibility)
type Product = {
  id: string;
  name: string;
  stock: number;
  price: string;
  created_at: string;
  category: string;
};

type Transaction = {
  id: string;
  order_id: string;
  total_amount: string;
  created_at: string;
  staff_id: string;
  profit?: number; // @deprecated Use expectedProfit
  expectedProfit?: number; // Total potential profit (TotalAmount - Cost)
  realizedProfit?: number; // Profit based on actual cash collected (AmountPaid - Cost)
  customer?: {
    id: string;
    name: string;
  } | null;
  // Payment tracking
  payment_type?: 'full' | 'installment';
  payment_method?: 'cash' | 'bank_transfer' | 'card';
  bank_name?: string;
  account_number?: string;
  amount_paid?: string;
  outstanding_balance?: string;
  payment_status?: 'completed' | 'pending';
  proof_of_payment?: string; // URL to uploaded receipt image
  is_online_order?: boolean;
  order_status?: string;
};

type Item = {
  product: string;
  quantity: number;
  unitCost: number;
  discountPercent?: number;
  unitMode?: 'piece' | 'pack';
  packQuantity?: number;
  packSize?: number;
  packName?: string | null;
  packPrice?: number | null;
};

// Payment options for record_sale
type PaymentOptions = {
  paymentType?: 'full' | 'installment' | 'credit';
  paymentMethod?: 'cash' | 'bank_transfer' | 'card';
  bankName?: string;
  accountNumber?: string;
  amountPaid?: number;
  creditDueDate?: string;
  notes?: string;
  installments?: Array<{
    amount: number;
    paymentMethod: 'cash' | 'bank_transfer' | 'card';
    bankName?: string;
    accountNumber?: string;
    notes?: string;
  }>;
  pointsRedeemed?: number;
  redemptionDiscount?: number;
};

// ... other types if any

// ... types ...

export const getProducts = async (): Promise<Product[]> => {
  try {
    const products = await api.products.getAll();
    return products.map((item: any) => ({
      id: item.id,
      name: item.name,
      stock: Number(item.stock) || 0,
      unitLabel: item.unitLabel || 'pcs',
      allowDecimalQty: Boolean(item.allowDecimalQty),
      price: item.price.toString(),
      costPrice: item.costPrice?.toString(),
      created_at: item.createdAt,
      category: item.categoryName || '',
      barcode: item.barcode ?? null,
      packSize: item.packSize ?? 1,
      packName: item.packName ?? null,
      packPrice: item.packPrice != null ? Number(item.packPrice) : null,
    }));
  } catch (error) {
    console.error('Failed to get products:', error);
    return [];
  }
};

export const getShop = async () => {
  try {
    return await api.shops.getCurrent();
  } catch (error) {
    console.error('Failed to get shop:', error);
    return null;
  }
};

export const getSales = async (): Promise<Transaction[]> => {
  try {
    const sales = await api.sales.getAll();

    const transactions: Transaction[] = [];
    for (const item of sales) {
      const staffName = item.staff?.name || 'Unknown';

      // Calculate profit
      let totalCost = 0;
      if (item.saleItems) {
        totalCost = item.saleItems.reduce((acc: number, saleItem: any) => {
          // Use historical costPrice from SaleItem if available (and > 0), otherwise fallback to current product cost
          const historicalCost = Number(saleItem.costPrice);
          const currentCost = Number(saleItem.product?.costPrice || 0);
          const cost = historicalCost > 0 ? historicalCost : currentCost;

          return acc + (saleItem.quantity * cost);
        }, 0);
      }

      const revenue = Number(item.totalAmount);
      // Only calculate profit if we have cost data (totalCost > 0 or explicit 0 cost)
      // If totalCost is 0, it might mean no cost data, so profit = revenue (100% margin) or 0? 
      // For now, assume 0 cost if not provided.
      // Calculate profit metrics
      // Expected Profit = Total Sale Value - Total Cost
      // Realized Profit = Amount Paid - Total Cost
      // (If realized profit is negative, it means we haven't covered costs yet)
      const expectedProfit = revenue - totalCost;
      const amountPaid = Number(item.amountPaid) || (item.paymentStatus === 'completed' ? revenue : 0);

      // Calculate Realized Profit: (AmountPaid / TotalRevenue) * ExpectedProfit
      // This distributes profit proportionally to the amount paid.
      const realizedProfit = revenue > 0
        ? (amountPaid / revenue) * expectedProfit
        : (amountPaid - totalCost);

      // Keep legacy profit field for compatibility (points to expected profit)
      const profit = expectedProfit;

      transactions.push({
        id: item.id,
        order_id: item.orderId,
        total_amount: item.totalAmount.toString(),
        created_at: item.createdAt,
        staff_id: staffName,
        profit,
        expectedProfit,
        realizedProfit,
        customer: item.customer || null,
        // Payment tracking fields
        payment_type: item.paymentType as Transaction['payment_type'],
        payment_method: item.paymentMethod as Transaction['payment_method'],
        bank_name: item.bankName,
        account_number: item.accountNumber,
        amount_paid: amountPaid.toString(),
        outstanding_balance: item.outstandingBalance?.toString(),
        payment_status: item.paymentStatus as Transaction['payment_status'],
        proof_of_payment: item.proofOfPayment || undefined,
        is_online_order: item.isOnlineOrder,
        order_status: item.orderStatus,
      });
    }

    return transactions;
  } catch (error) {
    console.error('Failed to get sales:', error);
    return [];
  }
};

export const getSale = async (id: string): Promise<Transaction | null> => {
  try {
    const sale = await api.sales.getById(id);
    if (!sale) return null;

    // Calculate profit
    let totalCost = 0;
    if (sale.saleItems) {
      totalCost = sale.saleItems.reduce((acc: number, saleItem: any) => {
        // Use historical costPrice from SaleItem if available (and > 0), otherwise fallback to current product cost
        const historicalCost = Number(saleItem.costPrice);
        const currentCost = Number(saleItem.product?.costPrice || 0);
        const cost = historicalCost > 0 ? historicalCost : currentCost;

        return acc + (saleItem.quantity * cost);
      }, 0);
    }

    const revenue = Number(sale.totalAmount);
    const amountPaid = Number(sale.amountPaid) || (sale.paymentStatus === 'completed' ? revenue : 0);
    const expectedProfit = revenue - totalCost;

    // Calculate Realized Profit: (AmountPaid / TotalRevenue) * ExpectedProfit
    const realizedProfit = revenue > 0
      ? (amountPaid / revenue) * expectedProfit
      : (amountPaid - totalCost);

    return {
      id: sale.id,
      order_id: sale.orderId,
      total_amount: sale.totalAmount.toString(),
      created_at: sale.createdAt,
      staff_id: sale.staff?.name || 'Unknown',
      profit: expectedProfit,
      expectedProfit,
      realizedProfit,
      customer: sale.customer || null,
      // Payment tracking fields
      payment_type: sale.paymentType as Transaction['payment_type'],
      payment_method: sale.paymentMethod as Transaction['payment_method'],
      bank_name: sale.bankName,
      account_number: sale.accountNumber,
      amount_paid: sale.amountPaid?.toString(),
      outstanding_balance: sale.outstandingBalance?.toString(),
      payment_status: sale.paymentStatus as Transaction['payment_status'],
      proof_of_payment: (sale as any).proofOfPayment,
      is_online_order: (sale as any).isOnlineOrder,
      order_status: (sale as any).orderStatus,
    };
  } catch (error) {
    console.log('Failed to fetch individual sale', error);
    return null;
  }
};

export const getSaleItems = async (sale_id: string): Promise<Item[]> => {
  try {
    const saleItems = await api.sales.getItems(sale_id);

    const items: Item[] = saleItems.map((item: any) => ({
      product: item.product?.name || 'Unknown',
      quantity: Number(item.quantity),
      unitMode: item.unitMode || undefined,
      packQuantity: item.packQuantity ?? undefined,
      packSize: item.packSize ?? undefined,
      packName: item.packName ?? undefined,
      packPrice: item.packPrice != null ? Number(item.packPrice) : undefined,
      unitCost: Number(item.price),
      costPrice: Number(item.costPrice || item.product?.costPrice || 0), // Include cost for UI margin calc
      discountPercent: Number(item.discountPercent ?? 0),
    }));

    return items;
  } catch (error) {
    console.error('Failed to get sale items:', error);
    return [];
  }
};

export async function getRecentItems() {
  try {
    const recentItems = await api.sales.getRecentItems(10);

    const items = [];
    for (const item of recentItems) {
      if (!item.product) continue;
      const product = item.product as any; // Cast to access potential categoryName not in type definition yet
      items.push({
        id: item.id,
        name: product.name,
        category: product.categoryName || product.category || '',
        variants: `${item.quantity} Variants`,
        price: Number(item.price),
      });
    }

    return items;
  } catch (error) {
    console.error('Failed to get recent items:', error);
    return [];
  }
}

export const addProduct = async (
  name: string,
  category: string,
  stock: number,
  price: number,
  costPrice?: number,
  supplierId?: string,
  barcode?: string | null,
  packSize?: number,
  packName?: string | null,
  packPrice?: number | null,
  unitLabel?: string,
  allowDecimalQty?: boolean,
) => {
  try {
    const product = await api.products.create({
      name,
      categoryName: category,
      stock,
      unitLabel: unitLabel || 'pcs',
      allowDecimalQty,
      price,
      costPrice,
      supplierId: supplierId || undefined,
      barcode: barcode ? barcode.trim() : null,
      packSize: packSize && packSize >= 1 ? Math.floor(packSize) : 1,
      packName: packName && packName.trim().length > 0 ? packName.trim() : null,
      packPrice: packPrice != null && packPrice >= 0 ? packPrice : null,
    } as any);

    return { success: true, data: product };
  } catch (error: any) {
    console.error('Failed to add product:', error);
    return { success: false, error: error.message };
  }
};

export async function getProfiles() {
  try {
    const [profiles, shop] = await Promise.all([
      api.staff.getAll(),
      api.shops.getCurrent(),
    ]);

    // Find current user profile
    const userProf = profiles.find((p: any) => p.id === api.shops.getCurrentShopId());

    return {
      profiles,
      userProf: userProf || (profiles.length > 0 ? profiles[0] : null)
    };
  } catch (error) {
    console.error('Failed to get profiles:', error);
    return { profiles: [], userProf: null };
  }
}

export const record_sale = async (
  items: Item[],
  customerId?: string,
  paymentOptions?: PaymentOptions
): Promise<any | null> => {
  try {
    if (!Array.isArray(items) || items.length === 0) {
      console.error('Invalid items array');
      return null;
    }

    // Calculate total with discounts
    let totalAmount = 0;
    const saleItems = items.map(item => {
      const packagedPieces = item.unitMode === 'pack'
        ? Math.min(item.quantity, (item.packQuantity || 0) * Math.max(1, item.packSize || 1))
        : 0;
      const packTotal = item.unitMode === 'pack' && item.packPrice != null
        ? (item.packPrice * (item.packQuantity || 0))
        : (item.unitCost * packagedPieces);
      const subtotal = packTotal + (item.unitCost * (item.quantity - packagedPieces));
      const discountPercent = item.discountPercent ?? 0;
      const discountAmount = (subtotal * discountPercent) / 100;
      const itemTotal = subtotal - discountAmount;
      totalAmount += itemTotal;

      return {
        productId: item.product,
        quantity: item.quantity,
        price: item.unitCost,
        discountPercent: discountPercent,
        unitMode: item.unitMode,
        packQuantity: item.packQuantity,
        packSize: item.packSize,
        packName: item.packName,
        packPrice: item.packPrice,
      };
    });

    // Apply loyalty redemption discount (floored at 0)
    const redemptionDiscount = Math.max(0, Number(paymentOptions?.redemptionDiscount || 0));
    const finalTotal = Math.max(0, totalAmount - redemptionDiscount);

    const { redemptionDiscount: _drop, ...sendOptions } = paymentOptions || {};

    const { enqueueSale, generateClientTempId } = await import('./offline/saleQueue');
    const { notifyQueueChanged } = await import('./offline/syncEngine');

    const clientTempId = generateClientTempId();
    const shopId = api.shops.getCurrentShopId();

    const createPayload = {
      items: saleItems,
      totalAmount: finalTotal,
      customerId,
      ...sendOptions,
      clientTempId,
    };

    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    // Short-circuit to the queue when we know we're offline
    if (isOffline) {
      if (!shopId) {
        console.error('Cannot queue offline sale: no active shop');
        return null;
      }
      await enqueueSale({
        clientTempId,
        shopId,
        payload: {
          items: saleItems,
          totalAmount: finalTotal,
          customerId,
          ...sendOptions,
        },
      });
      notifyQueueChanged();
      return {
        id: `queued-${clientTempId}`,
        orderId: `queued-${clientTempId.slice(0, 8)}`,
        queued: true,
        clientTempId,
        installments: [],
      };
    }

    try {
      const sale = await api.sales.create(createPayload as any);
      console.log('Sale recorded successfully');
      return sale;
    } catch (error: any) {
      // Network failure → fall back to queue. Server-returned HTTP errors already
      // come through apiCall as thrown Error with the server message; only transient
      // network-layer failures should queue, so we only queue when we can't reach the server.
      const looksLikeNetwork = /network|failed to fetch|load failed|ERR_/i.test(String(error?.message || error));
      if (looksLikeNetwork && shopId) {
        await enqueueSale({
          clientTempId,
          shopId,
          payload: {
            items: saleItems,
            totalAmount: finalTotal,
            customerId,
            ...sendOptions,
          },
        });
        notifyQueueChanged();
        return {
          id: `queued-${clientTempId}`,
          orderId: `queued-${clientTempId.slice(0, 8)}`,
          queued: true,
          clientTempId,
          installments: [],
        };
      }
      throw error;
    }
  } catch (error) {
    console.error('Failed to record sale:', error);
    return null;
  }
};

export const getDashboardStats = async () => {
  try {
    const stats = await api.reports.getStats();
    return stats;
  } catch (error) {
    console.error('Failed to get dashboard stats:', error);
    return null;
  }
};
