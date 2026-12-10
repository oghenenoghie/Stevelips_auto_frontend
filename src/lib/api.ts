const API_BASE = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") || "/api/v1";

const ACCESS_KEY = "stevelips_access_token";
const REFRESH_KEY = "stevelips_refresh_token";
const TENANT_KEY = "stevelips_tenant_id";

export function getStoredTokens() {
  if (typeof window === "undefined") {
    return { access: null, refresh: null, tenantId: null };
  }
  return {
    access: window.localStorage.getItem(ACCESS_KEY),
    refresh: window.localStorage.getItem(REFRESH_KEY),
    tenantId: window.localStorage.getItem(TENANT_KEY),
  };
}

export function setStoredTokens(access: string, refresh: string) {
  window.localStorage.setItem(ACCESS_KEY, access);
  window.localStorage.setItem(REFRESH_KEY, refresh);
}

export function setStoredTenantId(tenantId: string | null) {
  if (tenantId) {
    window.localStorage.setItem(TENANT_KEY, tenantId);
  } else {
    window.localStorage.removeItem(TENANT_KEY);
  }
}

export function clearStoredSession() {
  window.localStorage.removeItem(ACCESS_KEY);
  window.localStorage.removeItem(REFRESH_KEY);
  window.localStorage.removeItem(TENANT_KEY);
}

export class ApiError extends Error {
  status: number;
  payload: unknown;

  constructor(message: string, status: number, payload: unknown) {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

function extractErrorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== "object") return fallback;
  const record = payload as Record<string, unknown>;
  if (typeof record.detail === "string") return record.detail;
  if (Array.isArray(record.detail) && record.detail.length > 0) {
    return String(record.detail[0]);
  }
  for (const [key, value] of Object.entries(record)) {
    if (Array.isArray(value) && value.length > 0) {
      return `${key}: ${String(value[0])}`;
    }
    if (typeof value === "string") {
      return `${key}: ${value}`;
    }
  }
  return fallback;
}

async function refreshAccessToken(): Promise<string | null> {
  const { refresh } = getStoredTokens();
  if (!refresh) return null;

  const res = await fetch(`${API_BASE}/auth/token/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh }),
  });
  if (!res.ok) {
    clearStoredSession();
    return null;
  }
  const data = (await res.json()) as { access: string; refresh?: string };
  setStoredTokens(data.access, data.refresh || refresh);
  return data.access;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean; tenantId?: string | null } = {}
): Promise<T> {
  const { skipAuth = false, tenantId: explicitTenant, headers: extraHeaders, ...rest } = options;
  const tokens = getStoredTokens();
  const headers = new Headers(extraHeaders || {});

  if (!headers.has("Content-Type") && rest.body) {
    headers.set("Content-Type", "application/json");
  }
  if (!skipAuth && tokens.access) {
    headers.set("Authorization", `Bearer ${tokens.access}`);
  }
  const effectiveTenant = explicitTenant !== undefined ? explicitTenant : tokens.tenantId;
  if (!skipAuth && effectiveTenant) {
    headers.set("X-Tenant-Id", effectiveTenant);
  }

  let response = await fetch(`${API_BASE}${path}`, { ...rest, headers });

  if (response.status === 401 && !skipAuth && tokens.refresh) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      headers.set("Authorization", `Bearer ${newAccess}`);
      response = await fetch(`${API_BASE}${path}`, { ...rest, headers });
    }
  }

  const contentType = response.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await response.json().catch(() => null) : await response.text();

  if (!response.ok) {
    throw new ApiError(
      extractErrorMessage(payload, `Request failed (${response.status})`),
      response.status,
      payload
    );
  }

  return payload as T;
}

export async function downloadCsvExport(path: string, filename: string): Promise<void> {
  const tokens = getStoredTokens();
  const headers = new Headers();
  if (tokens.access) headers.set("Authorization", `Bearer ${tokens.access}`);
  if (tokens.tenantId) headers.set("X-Tenant-Id", tokens.tenantId);

  const response = await fetch(`${API_BASE}${path}`, { headers });
  if (!response.ok) {
    throw new ApiError(`Export failed (${response.status})`, response.status, null);
  }
  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export async function fetchApiHtml(path: string): Promise<string> {
  const buildHeaders = (accessToken: string | null, tenantId: string | null) => {
    const headers = new Headers();
    headers.set("Accept", "text/html");
    if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
    if (tenantId) headers.set("X-Tenant-Id", tenantId);
    return headers;
  };

  let tokens = getStoredTokens();
  let response = await fetch(`${API_BASE}${path}`, {
    headers: buildHeaders(tokens.access, tokens.tenantId),
  });

  if (response.status === 401 && tokens.refresh) {
    const renewed = await refreshAccessToken();
    if (renewed) {
      tokens = getStoredTokens();
      response = await fetch(`${API_BASE}${path}`, {
        headers: buildHeaders(renewed, tokens.tenantId),
      });
    }
  }

  if (!response.ok) {
    throw new ApiError(`Failed to load document (${response.status})`, response.status, null);
  }
  return response.text();
}

export function formatMoney(value: string | number, currency = "NGN"): string {
  const num = typeof value === "string" ? Number.parseFloat(value) : value;
  if (Number.isNaN(num)) return `${currency} 0.00`;
  const symbol = currency === "NGN" ? "₦" : `${currency} `;
  return `${symbol}${num.toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function statusTone(status: string): string {
  const normalized = status.toLowerCase();
  if (
    ["available", "active", "approved", "confirmed", "handed_over", "reconciled", "completed", "won", "posted"].includes(
      normalized
    )
  ) {
    return "badge-success";
  }
  if (["reserved", "inspection", "pending_approval", "pending", "submitted", "partially_refunded"].includes(normalized)) {
    return "badge-warn";
  }
  if (["sold", "converted", "issued", "qualified"].includes(normalized)) {
    return "badge-info";
  }
  if (["cancelled", "rejected", "suspended", "refunded", "lost", "reversed"].includes(normalized)) {
    return "badge-danger";
  }
  return "badge-neutral";
}
