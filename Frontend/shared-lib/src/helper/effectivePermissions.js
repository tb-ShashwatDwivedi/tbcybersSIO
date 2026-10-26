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

/** v2 /auth/me: roles[].name === "SUPER_ADMIN" */
export function isSuperAdminUser(user) {
  return normalizeRoleNames(user?.roles).some(
    (name) => String(name).toUpperCase() === "SUPER_ADMIN"
  );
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
          return roleNames.some((r) => String(r).toUpperCase() === "SUPER_ADMIN");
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

export function hasUserRelatedPermission(userPermissions) {
  const prefix = "cybersio.user.";
  return userPermissions.some((perm) =>
    String(perm).toLowerCase().startsWith(prefix)
  );
}

export function hasUserSettingsAccess(user, userProfile) {
  if (isSuperAdminUser(user)) return true;

  const userPermissions = getEffectivePermissions(user);
  if (hasCybersioPlatformPermission(userPermissions)) return true;
  if (hasUserRelatedPermission(userPermissions)) return true;

  const roleNames = normalizeRoleNames(user?.roles);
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
