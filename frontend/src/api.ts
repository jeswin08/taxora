import type { SessionUser, TokenPair } from "./types";

export async function api<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  const headersFor = (access: string | null) => {
    const headers = new Headers(options.headers);
    if (access) headers.set("Authorization", `Bearer ${access}`);
    if (!(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
    return headers;
  };
  let response = await fetch(path, { ...options, headers: headersFor(localStorage.getItem("access_token")) });
  const canRefresh = response.status === 401 &&
    !path.endsWith("/auth/login") &&
    !path.endsWith("/auth/refresh") &&
    !path.endsWith("/auth/logout") &&
    localStorage.getItem("refresh_token");
  if (canRefresh) {
    const refreshed = await fetch("/api/v1/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: localStorage.getItem("refresh_token") }),
    });
    if (refreshed.ok) {
      const tokens: TokenPair = await refreshed.json();
      localStorage.setItem("access_token", tokens.access_token);
      localStorage.setItem("refresh_token", tokens.refresh_token);
      response = await fetch(path, { ...options, headers: headersFor(tokens.access_token) });
    } else {
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
    }
  }
  if (response.status === 204) return null as T;
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error("The server returned an invalid response");
  }
  if (!response.ok) {
    const bodyRecord = typeof body === "object" && body !== null ? body as Record<string, unknown> : {};
    const error = typeof bodyRecord.error === "object" && bodyRecord.error !== null
      ? bodyRecord.error as Record<string, unknown>
      : {};
    throw new Error(typeof error.message === "string" ? error.message : "Request failed");
  }
  return body as T;
}

export const authApi = {
  login: (email: string, password: string) => api<TokenPair>(
    "/api/v1/auth/login",
    { method: "POST", body: JSON.stringify({ email, password }) },
  ),
  register: (full_name: string, email: string, password: string, role: string) =>
    api<SessionUser>("/api/v1/auth/register", { method: "POST", body: JSON.stringify({ full_name, email, password, role }) }),
  me: () => api<SessionUser>("/api/v1/auth/me"),
};
