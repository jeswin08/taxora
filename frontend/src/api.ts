export type Role = "Super Admin" | "Admin" | "Property Owner" | "Consultant";

const API = "http://127.0.0.1:8000";

export async function api(path: string, options: RequestInit = {}) {
  const access = localStorage.getItem("access_token");
  const headers = new Headers(options.headers);
  if (access) headers.set("Authorization", `Bearer ${access}`);
  if (!(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const response = await fetch(`${API}${path}`, { ...options, headers });
  if (response.status === 204) return null;
  const body = await response.json().catch(() => ({ error: { message: "The server returned an invalid response" } }));
  if (!response.ok) throw new Error(body.error?.message || "Request failed");
  return body;
}

export const authApi = {
  login: (email: string, password: string) =>
    api("/api/v1/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  register: (full_name: string, email: string, password: string, role: string) =>
    api("/api/v1/auth/register", { method: "POST", body: JSON.stringify({ full_name, email, password, role }) }),
  me: () => api("/api/v1/auth/me"),
};
