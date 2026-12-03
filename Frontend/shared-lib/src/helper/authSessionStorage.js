/** Cookie-backed session markers (HttpOnly JWT; no access_token in localStorage). */
export function isCookieAuthScheme() {
  try {
    const scheme = localStorage.getItem("auth_scheme");
    return scheme === "v2-cookie" || scheme === "legacy-cookie";
  } catch {
    return false;
  }
}

/** @deprecated prefer isCookieAuthScheme — kept for existing imports */
export function isV2CookieAuthScheme() {
  return isCookieAuthScheme();
}

const LOGGED_OUT_STORAGE_KEYS = [
  "access_token",
  "userJWT",
  "refresh_token",
  "session_id",
  "token_expires_in",
  "auth_scheme",
  "pam_token",
  "user_info",
  "user_profile",
  "keycloakAccessToken",
  "keycloakRefreshToken",
  "keycloak_id_token",
  "tbiam_access_token",
  "tbiam_refresh_token",
];

/** `?logged_out=1` means logout finished. Drop shell session markers before hydration. */
export function takeLoggedOutRequest() {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("logged_out") !== "1") return false;
    LOGGED_OUT_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
    sessionStorage.clear();
    params.delete("logged_out");
    const qs = params.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`
    );
    return true;
  } catch {
    return false;
  }
}

/** True when browser has a login session (bearer token or cookie scheme). */
export function hasStoredAuthSession() {
  try {
    if (localStorage.getItem("access_token")) return true;
    if (isCookieAuthScheme()) return true;
  } catch {
    /* ignore */
  }
  return false;
}

export function shouldAttemptSessionHydration() {
  return hasStoredAuthSession();
}

/** CyberSIO shell user signed in via TB IAM SSO (e.g. cookie session + Keycloak tokens). */
export function isCyberSioTbiamSsoShellSession() {
  try {
    if (localStorage.getItem("auth_scheme") !== "legacy-cookie") return false;
    const kc =
      localStorage.getItem("keycloakRefreshToken") ||
      localStorage.getItem("keycloakAccessToken") ||
      localStorage.getItem("keycloak_id_token");
    if (kc && String(kc).trim()) return true;
    const raw = localStorage.getItem("user_info");
    if (!raw) return false;
    const u = JSON.parse(raw);
    return u?.account_type === "sso" || Boolean(u?.sso_user_id);
  } catch {
    return false;
  }
}
