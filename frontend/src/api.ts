// Cliente API e tipos do Moriah Mercado
const RAW = process.env.EXPO_PUBLIC_BACKEND_URL || "";
export const API_BASE = `${RAW.replace(/\/$/, "")}/api`;

export type Category = { id: string; name: string };

export type Product = {
  id: string;
  pdv_product_id: string;
  sku?: string | null;
  ean?: string | null;
  name: string;
  description?: string;
  brand?: string | null;
  category_id?: string | null;
  unit: string;
  regular_price: number;
  club_price?: number | null;
  stock_quantity: number;
  active: boolean;
  image_url?: string | null;
};

export type CartItem = { product: Product; quantity: number };

export type Customer = {
  id: string;
  pdv_customer_id?: string | null;
  name: string;
  cpf: string;
  email: string;
  phone: string;
  club_active: boolean;
  accepted_club_terms: boolean;
  address?: CustomerAddress | null;
};

export type CustomerAddress = {
  zip_code?: string;
  street?: string;
  number?: string;
  complement?: string | null;
  district?: string;
  city?: string;
  state?: string;
  reference?: string | null;
};

export type OrderItem = {
  pdv_product_id: string;
  name?: string;
  quantity: number;
  regular_unit_price: number;
  club_unit_price: number;
  discount_reason?: string | null;
};

export type Order = {
  external_order_id: string;
  pdv_sale_id?: string | null;
  is_club_member: boolean;
  subtotal: number;
  club_discount: number;
  total: number;
  status: string;
  delivery_type: string;
  payment_method: string;
  scheduled_slot?: string | null;
  items: OrderItem[];
  created_at: string;
};

async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (init.headers) Object.assign(headers, init.headers as Record<string, string>);
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const text = await res.text();
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const j = JSON.parse(text);
      msg = j.detail || j.error || msg;
    } catch {}
    throw new Error(msg);
  }
  if (!text) return undefined as unknown as T;
  return JSON.parse(text) as T;
}

// ---- catalog ----
export const api = {
  async categories(): Promise<Category[]> {
    const r = await request<{ data: Category[] }>("/categories");
    return r.data;
  },
  async products(opts: { category_id?: string; q?: string } = {}): Promise<Product[]> {
    const qs = new URLSearchParams();
    if (opts.category_id) qs.set("category_id", opts.category_id);
    if (opts.q) qs.set("q", opts.q);
    const r = await request<{ data: Product[] }>(`/products?${qs.toString()}`);
    return r.data;
  },
  async registerCustomer(body: {
    name: string;
    cpf: string;
    email: string;
    phone: string;
    accepted_club_terms: boolean;
    address?: CustomerAddress;
  }): Promise<Customer> {
    return request<Customer>("/customers", { method: "POST", body: JSON.stringify(body) });
  },
  async loginCustomer(cpf: string): Promise<Customer> {
    const clean = cpf.replace(/\D/g, "");
    return request<Customer>(`/customers/by-cpf?cpf=${encodeURIComponent(clean)}`);
  },
  async validateClub(cpf: string): Promise<{ club_active: boolean; pdv_customer_id?: string | null; name?: string | null }> {
    return request("/club/validate", { method: "POST", body: JSON.stringify({ cpf }) });
  },
  async submitOrder(body: {
    external_order_id?: string;
    customer_pdv_id?: string | null;
    customer_cpf?: string | null;
    delivery_type: string;
    payment_method: string;
    scheduled_slot?: string | null;
    items: Array<{
      pdv_product_id: string;
      quantity: number;
      regular_unit_price: number;
      club_unit_price: number;
    }>;
  }): Promise<Order> {
    return request<Order>("/orders", { method: "POST", body: JSON.stringify(body) });
  },
  async listOrders(cpf?: string): Promise<Order[]> {
    const qs = cpf ? `?cpf=${encodeURIComponent(cpf)}` : "";
    const r = await request<{ data: Order[] }>(`/orders${qs}`);
    return r.data;
  },
  async health() {
    return request<{ status: string; pdv_configured: boolean }>("/health");
  },
};

// ---- formatters ----
export function formatBRL(v: number): string {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatCPF(v: string): string {
  const d = (v || "").replace(/\D/g, "").slice(0, 11);
  return d
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

export function formatPhone(v: string): string {
  const d = (v || "").replace(/\D/g, "").slice(0, 11);
  if (d.length <= 10) {
    return d.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d)/, "$1-$2");
  }
  return d.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d)/, "$1-$2");
}

export function formatCEP(v: string): string {
  const d = (v || "").replace(/\D/g, "").slice(0, 8);
  return d.replace(/(\d{5})(\d)/, "$1-$2");
}
