import {
  getEffectivePermissions,
  isSuperAdminUser,
} from "@tb/cybersio-platform-shared";

const TENANT_STORAGE_KEY = "rbac_selected_tenant_id";

export function canSwitchRbacTenant(user) {
  return isSuperAdminUser(user);
}

function pickTenantFields(source) {
  if (!source || typeof source !== "object") return null;
  const nested = source.tenant;
  const id = source.tenant_id ?? source.tenantId ?? nested?.id ?? null;
  if (!id) return null;
  const slug = source.tenant_slug ?? source.tenantSlug ?? nested?.slug ?? null;
  const name =
    source.tenant_name ??
    source.tenantName ??
    nested?.name ??
    nested?.display_name ??
    null;
  return { id, slug, name: name || slug || null };
}

export function resolveUserTenant(user, userProfile, userInfo) {
  for (const source of [user, userInfo, userProfile]) {
    const tenant = pickTenantFields(source);
    if (tenant) return tenant;
  }
  return { id: null, slug: null, name: null };
}

export function tenantDisplayLabel(tenant) {
  if (!tenant) return "—";
  return tenant.name || tenant.slug || "—";
}

export function readStoredTenantId() {
  try {
    return localStorage.getItem(TENANT_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function writeStoredTenantId(tenantId) {
  try {
    if (tenantId) localStorage.setItem(TENANT_STORAGE_KEY, tenantId);
    else localStorage.removeItem(TENANT_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function getPermissionsFromSession(user, userInfo) {
  return getEffectivePermissions(user || userInfo);
}
