const TOKEN_KEY = "hb_token";
const ROLE_KEY = "hb_role";
const UID_KEY = "hb_uid";

/** True only when running in a browser — guards all localStorage access from SSR. */
const isBrowser = typeof window !== "undefined";

function setCookie(name: string, value: string, days = 7) {
  if (typeof document === "undefined") return;
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
}

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(^|;\\s*)(${name})=([^;]*)`));
  return match ? decodeURIComponent(match[3]) : null;
}

function deleteCookie(name: string) {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; SameSite=Lax`;
}

export function setAuth(token: string, role: string, userId: number) {
  if (!isBrowser) return;
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(ROLE_KEY, role);
  localStorage.setItem(UID_KEY, String(userId));
  setCookie(TOKEN_KEY, token);
  setCookie(ROLE_KEY, role);
  setCookie(UID_KEY, String(userId));
}

export function clearAuth() {
  if (!isBrowser) return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(ROLE_KEY);
  localStorage.removeItem(UID_KEY);
  deleteCookie(TOKEN_KEY);
  deleteCookie(ROLE_KEY);
  deleteCookie(UID_KEY);
}

export function getToken(): string | null {
  if (!isBrowser) return null;
  return localStorage.getItem(TOKEN_KEY) || getCookie(TOKEN_KEY);
}

export function getRole(): string | null {
  if (!isBrowser) return null;
  return localStorage.getItem(ROLE_KEY) || getCookie(ROLE_KEY);
}

export function getUserId(): number | null {
  if (!isBrowser) return null;
  const v = localStorage.getItem(UID_KEY) || getCookie(UID_KEY);
  return v ? Number(v) : null;
}

export function isAuthenticated(): boolean {
  return !!getToken();
}

