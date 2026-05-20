import axios from "axios";
import { fetchConfig } from "../../config";
import {
  resolveSsoBackendUrl,
  getKeycloakSsoLoginRedirect,
} from "./authIntegration";

const fetchConfiguration = async () => {
  try {
    const configData = await fetchConfig();
    return configData;
  } catch (error) {
    console.error("Failed to load config", error);
    return {};
  }
};

/** Merge Keycloak / IAM role arrays on the user object for routing. */
export function collectTbiamRoles(user) {
  if (!user || typeof user !== "object") return [];
  const out = new Set();
  const add = (arr) => {
    if (!Array.isArray(arr)) return;
    arr.forEach((r) => {
      if (r != null && r !== "") out.add(String(r));
    });
  };
  add(user.keycloak_realm_roles);
  add(user.keycloak_client_roles);
  add(user.iam_roles);
  add(user.roles);
  return [...out];
}

/**
 * Roles that count as “known” for TB IAM microfrontends (must match IAM menu / product).
 * Users with none of these are sent to `/cybersio` (strict mode).
 */
const TBIAM_DEFINED_APP_ROLES = new Set([
  "admin",
  "user",
  "tbiam-admin",
  "tbiam_admin",
  "tbiam-read-only-user",
  "tbiam-user",
]);

/** True if the user has at least one TB IAM app role (explicit realm/client roles only). */
export function hasAnyDefinedTbiamAppRole(user) {
  const roles = collectTbiamRoles(user);
  return roles.some((r) => TBIAM_DEFINED_APP_ROLES.has(String(r)));
}

/**
 * Full `/iam` admin console (strict): only `tbiam-admin` or `tbiam_admin`.
 * `tbiam-read-only-user` and other roles use `/iamuser` or `/cybersio` only.
 */
export function canAccessTbiamAdmin(user) {
  if (!user || typeof user !== "object") return false;
  const roles = collectTbiamRoles(user);
  return roles.includes("tbiam-admin") || roles.includes("tbiam_admin");
}

/** End-user account console only (`tbiam-user`), no `/iam` admin access. */
export function isTbiamEndUserOnly(user) {
  if (!user || typeof user !== "object") return false;
  const roles = collectTbiamRoles(user);
  return roles.includes("tbiam-user") && !canAccessTbiamAdmin(user);
}

/** After TB IAM login (SSO, ROPC, or password), send the user to the right shell route. */
export function redirectByTbiamRoles(user) {
  const roles = collectTbiamRoles(user);

  const has = (r) => roles.includes(r);

  if (canAccessTbiamAdmin(user)) {
    window.location.href = "/iam/dashboard";
    return;
  }

  if (hasAnyDefinedTbiamAppRole(user)) {
    window.location.href = "/iamuser";
    return;
  }

  if (has("tbva-admin") || has("tbva-read-only-user") || has("tbva-user")) {
    window.location.href = "/va";
    return;
  }

  if (has("tbpamadmin")) {
    window.location.href = "/pam";
    return;
  }
  if (has("tbpamauditer")) {
    window.location.href = "/pam/session-list";
    return;
  }
  if (has("tbpamuser")) {
    window.location.href = "/pam/workbench";
    return;
  }

  window.location.href = "/cybersio";
}

/**
 * Persist tokens and user from /api/auth/sso/tbiam/complete (or similar) response body.
 */
export function persistTbiamLoginResponse(payload) {
  const d = payload?.data != null ? payload.data : payload;
  if (!d?.token || !d?.user) {
    throw new Error("Invalid TB IAM login response");
  }

  localStorage.setItem("access_token", d.token);
  localStorage.setItem("refresh_token", d.refreshToken || "");
  localStorage.setItem("pam_token", d.tbpamToken || "");
  localStorage.setItem("keycloakAccessToken", d.keycloakAccessToken || "");
  localStorage.setItem("keycloakRefreshToken", d.keycloakRefreshToken || "");

  const idTok = d.idToken || d.id_token || d.keycloakIdToken;
  if (idTok) {
    localStorage.setItem("keycloak_id_token", idTok);
  } else {
    localStorage.removeItem("keycloak_id_token");
  }

  localStorage.setItem("user_info", JSON.stringify(d.user));

  const roles = collectTbiamRoles(d.user);
  const legacyAdmin = Array.isArray(d.user.roles) && d.user.roles.includes("admin");
  const isAdmin =
    legacyAdmin ||
    roles.includes("admin") ||
    roles.some((r) => /admin/i.test(r));
  localStorage.setItem("isAdmin", String(!!isAdmin));
}

async function requireSsoBase() {
  const configuration = await fetchConfiguration();
  const base = resolveSsoBackendUrl(configuration);
  if (!base) {
    throw new Error("SSO_BACKEND_URL or BACKEND_URL is not configured");
  }
  return base;
}

function normalizeRealmList(body) {
  if (!body || typeof body !== "object") return [];
  if (Array.isArray(body)) {
    if (body.length && typeof body[0] === "object") {
      return body
        .map((x) => x?.realm || x?.name || x?.id)
        .filter(Boolean)
        .map(String);
    }
    return body.map(String);
  }
  const nested =
    body?.data?.realms ??
    (Array.isArray(body?.data) ? body.data : null) ??
    body?.realms ??
    body?.data;
  if (Array.isArray(nested)) {
    if (nested.length && typeof nested[0] === "object") {
      return nested
        .map((x) => x?.realm || x?.name || x?.id)
        .filter(Boolean)
        .map(String);
    }
    return nested.map(String);
  }
  return [];
}

export async function getTbiamRealms() {
  const base = await requireSsoBase();
  const res = await axios.get(`${base}/api/auth/sso/tbiam/realms`);
  return normalizeRealmList(res.data);
}

/**
 * @param {string} realm
 * @param {string} [redirectUri] optional OAuth redirect_uri (must match IdP registration)
 * @returns {Promise<string>} authUrl (browser redirect target)
 */
export async function getTbiamAuthUrl(realm, redirectUri) {
  const { authUrl } = await getKeycloakSsoLoginRedirect({ realm, redirectUri });
  return authUrl;
}

export async function completeTbiamSso(pending) {
  const base = await requireSsoBase();
  try {
    return await axios.get(`${base}/api/auth/sso/tbiam/complete`, {
      params: { pending: String(pending) },
    });
  } catch (e) {
    if (e?.response?.status === 405) {
      return axios.post(`${base}/api/auth/sso/tbiam/complete`, {
        pending: String(pending),
      });
    }
    throw e;
  }
}

export async function getTbiamLogoutUrl(postLogoutRedirectUri, idTokenHint) {
  const base = await requireSsoBase();
  const res = await axios.get(`${base}/api/auth/sso/tbiam/logout-url`, {
    params: {
      post_logout_redirect_uri: postLogoutRedirectUri,
      id_token_hint: idTokenHint,
    },
  });
  const data = res.data;
  return data?.logoutUrl || data?.url || data?.logout_url || null;
}
