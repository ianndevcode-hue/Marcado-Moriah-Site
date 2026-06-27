// Cliente API para funcionários (mobile) — reusa endpoints /api/admin
// Diferença do admin-api.ts: usa storage cross-platform (AsyncStorage/SecureStore) em vez de localStorage
import { API_BASE } from "@/src/api";
import { storage } from "@/src/utils/storage";

const TOKEN_KEY = "moriah.employee.token";

let cachedToken: string | null = null;

export async function loadEmployeeToken(): Promise<string | null> {
  if (cachedToken) return cachedToken;
  const t = await storage.secureGet<string>(TOKEN_KEY, "");
  cachedToken = t || null;
  return cachedToken;
}

export async function setEmployeeToken(token: string | null): Promise<void> {
  cachedToken = token;
  if (token) {
    await storage.secureSet(TOKEN_KEY, token);
  } else {
    await storage.secureRemove(TOKEN_KEY);
  }
}

export function getCachedEmployeeToken(): string | null {
  return cachedToken;
}

async function employeeRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await loadEmployeeToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (init.headers) Object.assign(headers, init.headers as Record<string, string>);

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const text = await res.text();
  if (res.status === 401) {
    await setEmployeeToken(null);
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

export type Recebimento = {
  id: string;
  numero?: string;
  nome_emit?: string;
  cnpj_emit?: string;
  valor_total?: number;
  status: "aguardando_conferencia" | "decisoes_aplicadas" | "conferido";
  itens: any[];
  conferencia?: { by: string; at: string; relatorio: any };
  created_at?: string;
};

export const employeeApi = {
  async login(email: string, password: string) {
    const r = await employeeRequest<{ token: string; email: string }>("/admin/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    await setEmployeeToken(r.token);
    return r;
  },
  async me() {
    return employeeRequest<{ email: string; role: string }>("/admin/me");
  },
  async listRecebimentos() {
    return employeeRequest<{ data: Recebimento[] }>("/admin/recebimento");
  },
  async getRecebimento(id: string) {
    return employeeRequest<Recebimento>(`/admin/recebimento/${id}`);
  },
  async conferir(id: string, payload: { conferente: string; conferido: { codigo: string; qtd: number }[] }) {
    return employeeRequest<any>(`/admin/recebimento/${id}/conferir`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  async logout() {
    await setEmployeeToken(null);
  },
};
