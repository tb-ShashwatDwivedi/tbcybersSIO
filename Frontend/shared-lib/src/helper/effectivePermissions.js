import { readStoredUserInfo } from "../api/users/tbiamSsoApi";

const PRODUCT_DEFS = [
  { code: "tbsiem", category: "Threat", label: "tbSIEM" },
  { code: "tbueba", category: "Threat", label: "tbUEBA" },
  { code: "tbsoar", category: "Threat", label: "tbSOAR" },
  { code: "tbnac", category: "Identity", label: "tbNAC" },
  { code: "tbiam", category: "Identity", label: "tbIAM" },
  { code: "tbpam", category: "Identity", label: "tbPAM" },
  { code: "tbva", category: "Risk", label: "tbVA" },
  { code: "tbpatchmanager", category: "Risk", label: "tbPatchManager" },
];

export function getEffectivePermissions(user) {
  const raw = user?.effectivePermissions ?? user?.effective_permissions ?? [];
  return Array.isArray(raw) ? raw.filter(Boolean) : [];
}

export function hasAnyPermission(userPermissions, required) {
  if (!required) return true;
  const needed = Array.isArray(required) ? required : [required];
  if (!needed.length) return true;
  const set = new Set(userPermissions);
  return needed.some((perm) => set.has(perm));
}

export function hasProductPermission(userPermissions, productCode) {
  const prefix = `${String(productCode).toLowerCase()}.`;
  return userPermissions.some((perm) => String(perm).toLowerCase().startsWith(prefix));
}

export function getProductsFromEffectivePermissions(userPermissions) {
  const categorized = {
    Threat: [],
    Identity: [],
    Risk: [],
    Others: [],
  };

  PRODUCT_DEFS.forEach(({ code, category, label }) => {
    if (hasProductPermission(userPermissions, code)) {
      if (!categorized[category].includes(label)) {
        categorized[category].push(label);
      }
    }
  });

  return categorized;
}

function normalizeRoleName(role) {
  if (!role) return "";
  if (typeof role === "string") return role;
  return role.name ?? role.label ?? "";
}

export function normalizeRoleNames(roles) {
  if (!Array.isArray(roles)) return [];
  return roles.map(normalizeRoleName).filter(Boolean);
}

/** v2 SUPER_ADMIN or legacy super_admin on roles. */
export function isSuperAdminUser(user) {
  return normalizeRoleNames(collectSessionRoleArrays(user, user)).some((name) => {
    const n = String(name).toLowerCase().replace(/-/g, "_");
    return (
      String(name).toUpperCase() === "SUPER_ADMIN" ||
      n === "super_admin" ||
      n === "superadmin"
    );
  });
}

/** v2 TENANT_ADMIN system role on session. */
export function isTenantAdminUser(user) {
  return normalizeRoleNames(collectSessionRoleArrays(user, user)).some(
    (name) => String(name).toUpperCase() === "TENANT_ADMIN",
  );
}

export function canViewLicenses(user) {
  return isSuperAdminUser(user) || isTenantAdminUser(user);
}

export function canManageLicenses(user) {
  return isSuperAdminUser(user);
}

export function hasCybersioPlatformPermission(userPermissions) {
  return (userPermissions || []).some((perm) =>
    String(perm).toLowerCase().startsWith("cybersio.")
  );
}

export function hasAnyCybersioPermission(user, requiredPermissions) {
  if (isSuperAdminUser(user)) return true;
  const userPermissions = getEffectivePermissions(user);
  return hasAnyPermission(userPermissions, requiredPermissions);
}

export function canAccessNavItem(item, userRole = [], userPermissions = []) {
  const roleNames = normalizeRoleNames(userRole);
  const hasRoleAccess = item?.roles?.length
    ? item.roles.some((role) => {
        const want = String(role).toLowerCase().replace(/-/g, "_");
        if (want === "super_admin" || want === "superadmin") {
          return roleNames.some((r) => {
            const n = String(r).toLowerCase().replace(/-/g, "_");
            return (
              String(r).toUpperCase() === "SUPER_ADMIN" ||
              n === "super_admin" ||
              n === "superadmin"
            );
          });
        }
        return roleNames.some(
          (r) => String(r).toLowerCase().replace(/-/g, "_") === want
        );
      })
    : false;
  const hasPermAccess = item?.permissions?.length
    ? hasAnyPermission(userPermissions, item.permissions)
    : false;

  if (item?.permissions?.length || item?.roles?.length) {
    return hasPermAccess || hasRoleAccess;
  }
  return true;
}

function isSettingsAdminRole(roleName) {
  const normalized = String(roleName).toLowerCase().replace(/_/g, "");
  return normalized === "admin" || normalized === "superadmin";
}

/** Role strings from session (roles only — user + user_info). */
export function collectSessionRoleArrays(user, userInfo) {
  const out = [];
  for (const src of [user, userInfo]) {
    if (!src || typeof src !== "object") continue;
    if (Array.isArray(src.roles)) out.push(...src.roles);
  }
  return out;
}

/** Legacy admin / super_admin from session roles + catalog (user vs user_info may differ). */
export function mergeSessionRoleNames(user, userInfo, userProfile) {
  const fromSession = normalizeRoleNames(collectSessionRoleArrays(user, userInfo));
  const fromCatalog =
    userProfile?.catalog_permissions
      ?.map((itm) => itm?.permission_name?.replace(/^cyb\./, ""))
      .filter(Boolean) ?? [];
  return [...new Set([...fromSession, ...fromCatalog])];
}

export function hasLegacySettingsRoleAccess(user, userInfo, userProfile) {
  return mergeSessionRoleNames(user, userInfo, userProfile).some((name) => {
    const n = String(name).toLowerCase().replace(/-/g, "_");
    return n === "admin" || n === "super_admin" || n === "superadmin";
  });
}

export function hasUserRelatedPermission(userPermissions) {
  const prefix = "cybersio.user.";
  return userPermissions.some((perm) =>
    String(perm).toLowerCase().startsWith(prefix)
  );
}

/**
 * IAM / rbac-console perms only (tb-rbac route gates).
 * Excludes product CyberSIO features that share the cybersio. prefix
 * (e.g. cybersio.audit_log.* → Audit Logs page, not User Settings).
 */
const RBAC_SETTINGS_PERM_PREFIXES = [
  "cybersio.user.",
  "cybersio.ldap.",
  "cybersio.group.",
  "cybersio.profile.",
  "cybersio.role.",
  "cybersio.permission.",
  "cybersio.scope.",
  "cybersio.policy.",
  "cybersio.authorization.",
  "cybersio.tenant.",
  "cybersio.password_policy.",
];

export function hasRbacSettingsPermission(userPermissions) {
  return (userPermissions || []).some((perm) => {
    const p = String(perm).toLowerCase();
    return RBAC_SETTINGS_PERM_PREFIXES.some((prefix) => p.startsWith(prefix));
  });
}

export { readStoredUserInfo };

export function hasUserSettingsAccess(user, userProfile, userInfo) {
  const info = userInfo || readStoredUserInfo();
  const session = user || info;
  if (isSuperAdminUser(session) || isSuperAdminUser(user)) return true;
  if (hasLegacySettingsRoleAccess(user, info, userProfile)) return true;

  const userPermissions = getEffectivePermissions(session);
  // v2 IAM: show User Settings like My Profile — door always open; routes/sidebar gate each section.
  if (userPermissions.length > 0) return true;
  if (hasRbacSettingsPermission(userPermissions)) return true;

  const roleNames = mergeSessionRoleNames(user, info, userProfile);
  if (roleNames.some(isSettingsAdminRole)) return true;

  const catalogRoles = ["cyb.admin", "cyb.super_admin", "admin", "super_admin", "superadmin"];
  return catalogRoles.some((role) =>
    userProfile?.catalog_permissions?.some((itm) => itm.permission_name === role)
  );
}

export function filterNavigation(navigation = [], userRole = [], userPermissions = []) {
  return navigation
    .map((item) => {
      if (Array.isArray(item.childList) && item.childList.length) {
        const childList = item.childList.filter((child) =>
          canAccessNavItem(child, userRole, userPermissions)
        );
        if (!childList.length) return null;
        return { ...item, childList };
      }
      if (!canAccessNavItem(item, userRole, userPermissions)) return null;
      return item;
    })
    .filter(Boolean);
}
