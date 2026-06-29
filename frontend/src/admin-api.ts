// Cliente API admin para web
import { API_BASE } from "@/src/api";

const ADMIN_TOKEN_KEY = "moriah.admin.token";

export function getAdminToken(): string | null {
  if (typeof localStorage === "undefined") return null;
  return localStorage.getItem(ADMIN_TOKEN_KEY);
}

export function setAdminToken(token: string | null): void {
  if (typeof localStorage === "undefined") return;
  if (token) localStorage.setItem(ADMIN_TOKEN_KEY, token);
  else localStorage.removeItem(ADMIN_TOKEN_KEY);
}

async function adminRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const token = getAdminToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (init.headers) Object.assign(headers, init.headers as Record<string, string>);

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const text = await res.text();
  if (res.status === 401) {
    setAdminToken(null);
    throw new Error("Sessão expirada. Faça login novamente.");
  }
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

export const adminApi = {
  async login(email: string, password: string) {
    const r = await adminRequest<{ token: string; email: string }>("/admin/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setAdminToken(r.token);
    return r;
  },
  async me() {
    return adminRequest<{ email: string; role: string }>("/admin/me");
  },
  async dashboard() {
    return adminRequest<any>("/admin/dashboard");
  },
  async list(entity: string, page = 1, pageSize = 50) {
    return adminRequest<any>(`/admin/pdv/${entity}?page=${page}&page_size=${pageSize}`);
  },
  async get(entity: string, cod: string) {
    return adminRequest<any>(`/admin/pdv/${entity}/${cod}`);
  },
  async create(entity: string, payload: any) {
    return adminRequest<any>(`/admin/pdv/${entity}`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  async update(entity: string, cod: string, payload: any) {
    return adminRequest<any>(`/admin/pdv/${entity}/${cod}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  async remove(entity: string, cod: string) {
    return adminRequest<any>(`/admin/pdv/${entity}/${cod}`, { method: "DELETE" });
  },
  async leads() {
    return adminRequest<{ data: any[]; total: number }>("/admin/leads");
  },
  async sync() {
    return adminRequest<any>("/admin/sync", { method: "POST" });
  },
  async clearCache() {
    return adminRequest<{ cleared: number }>("/admin/cache/clear", { method: "POST" });
  },
  // ---- Estoque ----
  async estoqueOp(op: "entrada" | "saida" | "devolucao" | "inventario", payload: any) {
    return adminRequest<any>(`/admin/estoque/${op}`, { method: "POST", body: JSON.stringify(payload) });
  },
  async estoqueSaldo(codProduto: string | number) {
    return adminRequest<any>(`/admin/estoque/saldo/${codProduto}`);
  },
  async estoqueMovs(limit = 50) {
    return adminRequest<{ data: any[]; total: number }>(`/admin/estoque/movimentacoes?limit=${limit}`);
  },
  // ---- Cotações ----
  async cotacaoAplicarVencedor(cotId: string, body: any) {
    return adminRequest<any>(`/admin/cotacoes/${cotId}/aplicar-vencedor`, { method: "POST", body: JSON.stringify(body) });
  },
  // ---- Recebimento NF-e ----
  async recvList() {
    return adminRequest<{ data: any[] }>(`/admin/recebimento`);
  },
  async recvGet(id: string) {
    return adminRequest<any>(`/admin/recebimento/${id}`);
  },
  async recvDecisoes(id: string, decisoes: any[]) {
    return adminRequest<any>(`/admin/recebimento/${id}/decisoes`, { method: "POST", body: JSON.stringify({ decisoes }) });
  },
  async recvCadastrarProduto(id: string, body: any) {
    return adminRequest<any>(`/admin/recebimento/${id}/cadastrar-produto`, { method: "POST", body: JSON.stringify(body) });
  },
  async recvConferir(id: string, conferido: any[], conferente: string) {
    return adminRequest<any>(`/admin/recebimento/${id}/conferir`, { method: "POST", body: JSON.stringify({ conferido, conferente }) });
  },
};

export const publicApi = {
  async clubSignup(body: { name: string; email: string; phone: string; cpf?: string }) {
    const res = await fetch(`${API_BASE}/web/club-signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, consent: true }),
    });
    if (!res.ok) throw new Error("Falha ao enviar cadastro");
    return res.json();
  },
  async storeInfo() {
    const res = await fetch(`${API_BASE}/web/store-info`);
    return res.json();
  },
};
