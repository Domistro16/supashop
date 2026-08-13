'use client';
import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

export type CartItem = {
    id: string; // cart-line id: product id + selected unit mode
    productId: string;
    name: string;
    price: number;
    quantity: number; // inventory pieces; this is what the server deducts
    unitMode: 'piece' | 'pack';
    unitQuantity: number;
    packSize?: number;
    packName?: string | null;
    packPrice?: number | null;
    stock: number;
};

interface CartContextType {
    items: CartItem[];
    addItem: (item: CartItem) => void;
    removeItem: (id: string) => void;
    updateQuantity: (id: string, delta: number) => void;
    clearCart: () => void;
    total: number;
    itemCount: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children, shopName }: { children: ReactNode; shopName: string }) {
    const [items, setItems] = useState<CartItem[]>([]);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
        const saved = localStorage.getItem(`supashop_cart_${shopName}`);
        if (saved) {
            try {
                const restored = JSON.parse(saved);
                if (Array.isArray(restored)) {
                    setItems(restored.map((item) => ({
                        ...item,
                        productId: item.productId || item.id,
                        unitMode: item.unitMode || 'piece',
                        unitQuantity: item.unitQuantity || item.quantity || 1,
                        stock: item.stock || Number.MAX_SAFE_INTEGER,
                    })));
                }
            } catch (e) {
                console.error("Failed to parse cart", e);
            }
        }
    }, [shopName]);

    useEffect(() => {
        if (mounted) {
            localStorage.setItem(`supashop_cart_${shopName}`, JSON.stringify(items));
        }
    }, [items, shopName, mounted]);

    const addItem = (newItem: CartItem) => {
        setItems((prev) => {
            const existing = prev.find((i) => i.id === newItem.id);
            if (existing) {
                return prev.map((i) => {
                    if (i.id !== newItem.id) return i;
                    const maxUnits = i.unitMode === 'pack' ? Math.floor(i.stock / Math.max(1, i.packSize || 1)) : i.stock;
                    const unitQuantity = Math.min(maxUnits, i.unitQuantity + newItem.unitQuantity);
                    return { ...i, unitQuantity, quantity: unitQuantity * (i.unitMode === 'pack' ? Math.max(1, i.packSize || 1) : 1) };
                });
            }
            return [...prev, newItem];
        });
    };

    const removeItem = (id: string) => {
        setItems((prev) => prev.filter((i) => i.id !== id));
    };

    const updateQuantity = (id: string, delta: number) => {
        setItems(prev => prev.map(item => {
            if (item.id === id) {
                const maxUnits = item.unitMode === 'pack' ? Math.floor(item.stock / Math.max(1, item.packSize || 1)) : item.stock;
                const unitQuantity = Math.max(1, Math.min(maxUnits, item.unitQuantity + delta));
                return { ...item, unitQuantity, quantity: unitQuantity * (item.unitMode === 'pack' ? Math.max(1, item.packSize || 1) : 1) };
            }
            return item;
        }));
    };

    const clearCart = () => setItems([]);

    const total = items.reduce((sum, item) => sum + (
        item.unitMode === 'pack'
            ? item.unitQuantity * (item.packPrice ?? item.price * Math.max(1, item.packSize || 1))
            : item.price * item.quantity
    ), 0);
    const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

    return (
        <CartContext.Provider value={{ items, addItem, removeItem, updateQuantity, clearCart, total, itemCount }}>
            {children}
        </CartContext.Provider>
    );
}

export const useCart = () => {
    const context = useContext(CartContext);
    if (!context) throw new Error("useCart must be used within CartProvider");
    return context;
};
