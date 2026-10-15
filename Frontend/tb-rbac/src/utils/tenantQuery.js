let activeTenantId = null;
let attachTenantOnWrites = false;

export function setActiveTenantId(tenantId) {
  activeTenantId = tenantId || null;
}

export function getActiveTenantId() {
  return activeTenantId;
}

export function setAttachTenantOnWrites(enabled) {
  attachTenantOnWrites = Boolean(enabled);
}

export function shouldAttachTenantToWrites() {
  return attachTenantOnWrites && Boolean(getActiveTenantId());
}

export function shouldAttachTenantToReads() {
  return Boolean(getActiveTenantId());
}

export function isTenantCatalogUrl(url) {
  if (!url || typeof url !== "string") return false;
  return url.includes("/v2/api/tenants");
}

export function appendTenantIdToUrl(url, tenantId = getActiveTenantId()) {
  if (!tenantId || !url) return url;
  if (isTenantCatalogUrl(url)) return url;
  if (/[?&]tenantId=/.test(url)) return url;
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}tenantId=${encodeURIComponent(tenantId)}`;
}
