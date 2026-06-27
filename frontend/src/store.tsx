// Store global (carrinho, cliente, pedidos) com Context API + persistência local
import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from "react";
import { storage } from "@/src/utils/storage";
import { api, CartItem, Customer, Product, Order } from "@/src/api";

const KEY_CUSTOMER = "moriah.customer";
const KEY_CART = "moriah.cart";
const KEY_ORDERS = "moriah.orders";

type CartLine = { product: Product; quantity: number };

interface Ctx {
  customer: Customer | null;
  setCustomer: (c: Customer | null) => Promise<void>;
  isClubMember: boolean;

  cart: CartLine[];
  cartCount: number;
  cartSubtotal: number;
  cartClubDiscount: number;
  cartTotal: number;

  addToCart: (p: Product, qty?: number) => Promise<void>;
  setQuantity: (productId: string, qty: number) => Promise<void>;
  removeFromCart: (productId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  getQty: (productId: string) => number;

  orders: Order[];
  addOrder: (o: Order) => Promise<void>;

  refreshAll: () => Promise<void>;
  ready: boolean;
}

const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [customer, setCustomerState] = useState<Customer | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const c = await storage.getItem<any>(KEY_CUSTOMER, null);
      const k = await storage.getItem<any>(KEY_CART, null);
      const o = await storage.getItem<any>(KEY_ORDERS, null);
      if (c) setCustomerState(c as Customer);
      if (Array.isArray(k)) setCart(k as CartLine[]);
      if (Array.isArray(o)) setOrders(o as Order[]);
      setReady(true);
    })();
  }, []);

  const setCustomer = useCallback(async (c: Customer | null) => {
    setCustomerState(c);
    if (c) await storage.setItem(KEY_CUSTOMER, c as any);
    else await storage.removeItem(KEY_CUSTOMER);
  }, []);

  const persistCart = useCallback(async (next: CartLine[]) => {
    setCart(next);
    await storage.setItem(KEY_CART, next as any);
  }, []);

  const addToCart = useCallback(async (p: Product, qty = 1) => {
    const idx = cart.findIndex((c) => c.product.id === p.id);
    let next: CartLine[];
    if (idx >= 0) {
      next = [...cart];
      next[idx] = { ...next[idx], quantity: next[idx].quantity + qty };
    } else {
      next = [...cart, { product: p, quantity: qty }];
    }
    await persistCart(next);
  }, [cart, persistCart]);

  const setQuantity = useCallback(async (productId: string, qty: number) => {
    const next = cart
      .map((c) => (c.product.id === productId ? { ...c, quantity: Math.max(0, qty) } : c))
      .filter((c) => c.quantity > 0);
    await persistCart(next);
  }, [cart, persistCart]);

  const removeFromCart = useCallback(async (productId: string) => {
    await persistCart(cart.filter((c) => c.product.id !== productId));
  }, [cart, persistCart]);

  const clearCart = useCallback(async () => {
    await persistCart([]);
  }, [persistCart]);

  const getQty = useCallback((productId: string) => {
    return cart.find((c) => c.product.id === productId)?.quantity ?? 0;
  }, [cart]);

  const addOrder = useCallback(async (o: Order) => {
    const next = [o, ...orders];
    setOrders(next);
    await storage.setItem(KEY_ORDERS, next as any);
  }, [orders]);

  const refreshAll = useCallback(async () => {
    // placeholder: catálogo/pedidos remotos podem ser recarregados aqui
  }, []);

  const isClubMember = !!customer?.club_active;

  const cartSubtotal = useMemo(
    () => cart.reduce((s, l) => s + l.product.regular_price * l.quantity, 0),
    [cart],
  );
  const cartClubDiscount = useMemo(() => {
    if (!isClubMember) return 0;
    return cart.reduce((s, l) => {
      if (l.product.club_price && l.product.club_price < l.product.regular_price) {
        return s + (l.product.regular_price - l.product.club_price) * l.quantity;
      }
      return s;
    }, 0);
  }, [cart, isClubMember]);
  const cartTotal = cartSubtotal - cartClubDiscount;
  const cartCount = cart.reduce((s, l) => s + l.quantity, 0);

  const value: Ctx = {
    customer,
    setCustomer,
    isClubMember,
    cart,
    cartCount,
    cartSubtotal,
    cartClubDiscount,
    cartTotal,
    addToCart,
    setQuantity,
    removeFromCart,
    clearCart,
    getQty,
    orders,
    addOrder,
    refreshAll,
    ready,
  };
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Ctx {
  const v = useContext(StoreContext);
  if (!v) throw new Error("StoreProvider missing");
  return v;
}

// Catalog hook (busca categorias + produtos do backend)
export function useCatalog() {
  const [categories, setCategories] = useState<any[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [cats, prods] = await Promise.all([api.categories(), api.products()]);
      setCategories(cats);
      setProducts(prods);
    } catch (e: any) {
      setError(e?.message || "Falha ao carregar catálogo");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { categories, products, loading, error, reload: load };
}
