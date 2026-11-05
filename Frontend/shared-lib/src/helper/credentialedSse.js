/** Append ?token= only when a real access token exists (never token=null). */
export function appendSseTokenQuery(url, token) {
  const base = String(url || "");
  const t = token != null ? String(token).trim() : "";
  if (!base || !t || t === "null" || t === "undefined") return base;
  const separator = base.includes("?") ? "&" : "?";
  return `${base}${separator}token=${encodeURIComponent(t)}`;
}

/**
 * EventSource with cookies (and optional ?token= for bearer sessions).
 * Cross-site needs backend CORS credentials + SameSite=None cookies.
 */
export function openCredentialedEventSource(url) {
  return new EventSource(url, { withCredentials: true });
}
