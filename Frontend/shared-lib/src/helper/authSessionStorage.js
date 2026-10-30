/** True when we should treat the browser as having a login session (not only access_token). */
export function hasStoredAuthSession() {
  try {
    if (localStorage.getItem("access_token")) return true;
    if (localStorage.getItem("auth_scheme") === "v2-cookie") return true;
    if (localStorage.getItem("user_info") && localStorage.getItem("access_token")) {
      return true;
    }
  } catch {
    /* ignore */
  }
  return false;
}

export function isV2CookieAuthScheme() {
  try {
    return localStorage.getItem("auth_scheme") === "v2-cookie";
  } catch {
    return false;
  }
}

export function shouldAttemptSessionHydration() {
  return hasStoredAuthSession();
}
