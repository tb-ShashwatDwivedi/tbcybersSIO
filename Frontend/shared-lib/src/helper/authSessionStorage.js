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
