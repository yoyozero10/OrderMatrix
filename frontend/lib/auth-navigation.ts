export function loginHref(next: string) {
  return authPageHref("/login", next);
}

export function authPageHref(path: string, next: string | null, query?: URLSearchParams) {
  const params = new URLSearchParams(query);
  if (next) params.set("next", next);
  const search = params.toString();
  return search ? `${path}?${search}` : path;
}

export function safeAuthDestination(value: string | null): string | null {
  if (!value?.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  const url = new URL(value, "https://ordermatrix.invalid");
  if (url.origin !== "https://ordermatrix.invalid" ||
    /^\/(login|register|forgot-password|reset-password)(\/|$)/.test(url.pathname)) return null;
  return url.pathname + url.search + url.hash;
}
