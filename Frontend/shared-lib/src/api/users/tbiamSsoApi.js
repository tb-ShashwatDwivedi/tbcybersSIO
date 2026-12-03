import axios from "axios";
import { fetchConfig } from "../../config";
import { resolvePamTokenFromLogin } from "../../helper/pamLoginToken";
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

export function decodeJwtPayload(token) {
  if (!token || typeof token !== "string") return null;
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const normalized = payload.padEnd(
      payload.length + ((4 - (payload.length % 4)) % 4),
      "="
    );
    return JSON.parse(atob(normalized));
  } catch {
    return null;
  }
}

/** Realm + client roles from Keycloak access / id token (source of truth for API checks). */
export function collectTbiamRolesFromKeycloakToken() {
  const token =
    (typeof localStorage !== "undefined" &&
      (localStorage.getItem("keycloakAccessToken") ||
        localStorage.getItem("keycloak_id_token"))) ||
    "";
  const payload = decodeJwtPayload(token);
  if (!payload) return [];

  const realm = Array.isArray(payload.realm_access?.roles)
    ? payload.realm_access.roles
    : [];
  const client = Object.values(payload.resource_access || {}).flatMap((entry) =>
    Array.isArray(entry?.roles) ? entry.roles : []
  );
  return [...realm, ...client];
}

/** Merge Keycloak / IAM role arrays on the user object, session, and JWT. */
export function collectTbiamRoles(user) {
  const out = new Set();
  const add = (arr) => {
    if (!Array.isArray(arr)) return;
    arr.forEach((r) => {
      if (r != null && r !== "") out.add(String(r));
    });
  };

  if (user && typeof user === "object") {
    add(user.keycloak_realm_roles);
    add(user.keycloak_client_roles);
    add(user.iam_roles);
    add(user.roles);
  }

  add(collectTbiamRolesFromKeycloakToken());
  return [...out];
}

/** Read user_info from localStorage (if present). */
export function readStoredUserInfo() {
  try {
    const raw = localStorage.getItem("user_info");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Merge JWT + stored roles into user_info so UI and API headers stay aligned with Keycloak.
 */
export function syncTbiamSessionRoles(extraRoles = []) {
  const stored = readStoredUserInfo() || {};
  const merged = {
    ...stored,
    keycloak_realm_roles: [
      ...collectTbiamRolesFromKeycloakToken(),
      ...(stored.keycloak_realm_roles || []),
      ...(Array.isArray(extraRoles) ? extraRoles : []),
    ],
  };
  const enriched = enrichUserWithTbiamRoles(merged);
  try {
    localStorage.setItem("user_info", JSON.stringify(enriched));
  } catch {
    /* ignore */
  }
  return enriched;
}

/** Normalize role keys: lowercase, hyphens only (Keycloak underscore aliases included). */
export function normalizeTbiamRoleKey(role) {
  return String(role ?? "")
    .trim()
    .toLowerCase()
    .replace(/_/g, "-");
}

function readStoredUserProfileForAccess() {
  try {
    const raw = localStorage.getItem("user_profile");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Check RBAC catalog permission from login profile (SSO users may have any role name). */
export function hasCatalogPermission(permissionName, userProfile = null) {
  const profile = userProfile ?? readStoredUserProfileForAccess();
  return (profile?.catalog_permissions ?? []).some(
    (entry) => entry?.permission_name === permissionName
  );
}

/** Normalize IdP role lists on user_info. */
export function enrichUserWithTbiamRoles(user) {
  if (!user || typeof user !== "object") return user;
  const canonical = [
    ...new Set(collectTbiamRoles(user).map(normalizeTbiamRoleKey).filter(Boolean)),
  ];
  return {
    ...user,
    keycloak_realm_roles: [
      ...new Set(
        [...(user.keycloak_realm_roles || []), ...canonical].map(
          normalizeTbiamRoleKey
        )
      ),
    ].filter(Boolean),
    roles: [
      ...new Set([...(user.roles || []), ...canonical].map(normalizeTbiamRoleKey)),
    ].filter(Boolean),
  };
}

/** True when the user has TB IAM admin access via RBAC catalog permissions. */
export function canAccessTbiamAdmin(_user) {
  return (
    hasCatalogPermission("tbiam.admin") || hasCatalogPermission("cyb.admin")
  );
}

/** End-user account console only — no `/iam` admin access. */
export function isTbiamEndUserOnly(_user) {
  return (
    hasCatalogPermission("tbiam.user") &&
    !canAccessTbiamAdmin() &&
    !hasCatalogPermission("tbiam.manager")
  );
}

/** `/iamuser` → Request Access (employees; admins can use all self-service screens). */
export function canAccessIamUserRequestAccess(_user) {
  if (canAccessTbiamAdmin()) return true;
  return (
    hasCatalogPermission("tbiam.user") || hasCatalogPermission("tbiam.manager")
  );
}

/** `/iamuser` → Grant Access + audit logs (managers; admins included). */
export function canAccessIamUserGrantAccess(_user) {
  if (canAccessTbiamAdmin()) return true;
  return hasCatalogPermission("tbiam.manager");
}

/** True if the user has any TB IAM catalog permission (admin, manager, or user). */
export function hasAnyDefinedTbiamAppRole(_user) {
  return (
    canAccessTbiamAdmin() ||
    hasCatalogPermission("tbiam.manager") ||
    hasCatalogPermission("tbiam.user")
  );
}

/** After TB IAM login (SSO, ROPC, or password), send the user to the right shell route. */
export function redirectByTbiamRoles(user) {
  const roles = collectTbiamRoles(user).map(normalizeTbiamRoleKey);
  const has = (r) => roles.includes(normalizeTbiamRoleKey(r));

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
  // Payload shape can be:
  // 1) direct backend result: { token, refreshToken, user, data, rbacCatalogExternalUserProfile, ... }
  // 2) axios response body (same as #1)
  // 3) axios response wrapper: { data: <backend result> }
  // We must prefer the object that actually has `token` + `user` at its top level.
  const d =
    payload?.user
      ? payload
      : payload?.data?.user
        ? payload.data
        : payload?.data != null
          ? payload.data
          : payload;
  if (!d?.user) {
    throw new Error("Invalid TB IAM login response");
  }

  const pamToken = resolvePamTokenFromLogin(d);
  if (pamToken) {
    localStorage.setItem("pam_token", pamToken);
  }

  // Gateway Set-Cookie is the session. Do not copy token/refreshToken into localStorage.
  localStorage.setItem("auth_scheme", "legacy-cookie");
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  localStorage.removeItem("userJWT");
  localStorage.setItem("keycloakAccessToken", d.keycloakAccessToken || "");
  localStorage.setItem("keycloakRefreshToken", d.keycloakRefreshToken || "");

  const idTok = d.idToken || d.id_token || d.keycloakIdToken;
  if (idTok) {
    localStorage.setItem("keycloak_id_token", idTok);
  } else {
    localStorage.removeItem("keycloak_id_token");
  }

  const enrichedUser = enrichUserWithTbiamRoles(d.user);
  const catalogProfile = d.rbacCatalogExternalUserProfile;
  if (catalogProfile && typeof catalogProfile === 'object') {
    if (Array.isArray(catalogProfile.products)) {
      enrichedUser.products = catalogProfile.products;
    }
    if (Array.isArray(catalogProfile.role_assignments)) {
      enrichedUser.role_assignments = catalogProfile.role_assignments;
    }
  }
  const iamPayload = decodeJwtPayload(d.keycloakAccessToken || d.iamAccessToken || "");
  const iamPermissions = Array.isArray(iamPayload?.permissions)
    ? iamPayload.permissions
    : Array.isArray(d.permissions)
      ? d.permissions
      : [];
  if (iamPermissions.length && !Array.isArray(enrichedUser.permissions)) {
    enrichedUser.permissions = iamPermissions;
  }
  localStorage.setItem("user_info", JSON.stringify(enrichedUser));
  if (d.rbacCatalogExternalUserProfile != null) {
    localStorage.setItem(
      "user_profile",
      JSON.stringify(d.rbacCatalogExternalUserProfile)
    );
  }
  if (d.user_profiles != null) {
    localStorage.setItem("mappedProfile", JSON.stringify(d.user_profiles));
  }
  if (d.user?.keycloak_realm) {
    localStorage.setItem("tbiam_realm", String(d.user.keycloak_realm));
  }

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
  const res = await axios.get(`${base}/api/auth/sso/tbiam/realms`, { withCredentials: true });
  return normalizeRealmList(res.data);
}

/**
 * @param {string} realm
 * @param {string} [redirectUri] optional OAuth redirect_uri (must match IdP registration)
 * @returns {Promise<string>} authUrl (browser redirect target)
 */
export async function getTbiamAuthUrl(realm, redirectUri) {
  const { authUrl } = await getKeycloakSsoLoginRedirect({ realm, redirectUri });
  try {
    const loggedOut =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("logged_out") === "1";
    if (loggedOut && authUrl) {
      const url = new URL(authUrl);
      url.searchParams.set("prompt", "login");
      return url.toString();
    }
  } catch {
    // keep original auth URL
  }
  return authUrl;
}

export async function completeTbiamSso(pending) {
  const base = await requireSsoBase();
  try {
    return await axios.get(`${base}/api/auth/sso/tbiam/complete`, {
      params: { pending: String(pending) },
      withCredentials: true,
    });
  } catch (e) {
    if (e?.response?.status === 405) {
      return axios.post(`${base}/api/auth/sso/tbiam/complete`, {
        pending: String(pending),
      }, { withCredentials: true });
    }
    throw e;
  }
}

const appendTbiamLogoutQuery = (
  logoutBase,
  { postLogoutRedirectUri, idTokenHint, realm } = {}
) => {
  const url = new URL(
    String(logoutBase || "").includes("/v1/tbiam/auth/logout")
      ? String(logoutBase)
      : `${String(logoutBase || "").replace(/\/$/, "")}/v1/tbiam/auth/logout`
  );
  if (postLogoutRedirectUri) {
    url.searchParams.set("post_logout_redirect_uri", postLogoutRedirectUri);
  }
  if (idTokenHint) {
    url.searchParams.set("id_token_hint", idTokenHint);
  }
  if (realm) {
    url.searchParams.set("realm", realm);
  }
  return url.toString();
};

export async function getTbiamLogoutUrl(postLogoutRedirectUri, idTokenHint, realm) {
  const configuration = await fetchConfiguration();
  const configuredLogout =
    configuration?.TBIAM_LOGOUT_URL || configuration?.IAM_AUTH_URL;
  if (configuredLogout) {
    return appendTbiamLogoutQuery(configuredLogout, {
      postLogoutRedirectUri,
      idTokenHint,
      realm,
    });
  }

  const base = await requireSsoBase();
  const params = {
    post_logout_redirect_uri: postLogoutRedirectUri,
    id_token_hint: idTokenHint,
  };
  if (realm) params.realm = realm;
  const res = await axios.get(`${base}/api/auth/sso/tbiam/logout-url`, {
    params,
    withCredentials: true,
  });
  const data = res.data;
  return data?.logoutUrl || data?.url || data?.logout_url || null;
}
