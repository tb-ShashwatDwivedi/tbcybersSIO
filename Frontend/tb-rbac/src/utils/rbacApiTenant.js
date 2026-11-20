import {
  appendTenantIdToUrl,
  getActiveTenantId,
  isTenantCatalogUrl,
  shouldAttachTenantToWrites,
} from "./tenantQuery";

let installed = false;

function shouldAttachTenant(url) {
  if (!url || typeof url !== "string") return false;
  if (isTenantCatalogUrl(url)) return false;
  return url.includes("/v2/api/");
}

function shouldAttachForMethod(method) {
  const normalized = String(method || "get").toLowerCase();
  if (normalized === "get") return Boolean(getActiveTenantId());
  if (["post", "put", "patch", "delete"].includes(normalized)) {
    return shouldAttachTenantToWrites();
  }
  return false;
}

export function installRbacTenantInterceptor(apiClient) {
  if (installed || !apiClient?.interceptors?.request) return;
  installed = true;

  apiClient.interceptors.request.use((config) => {
    if (!shouldAttachForMethod(config.method)) return config;

    const tenantId = getActiveTenantId();
    if (!tenantId) return config;

    // shortcut: one tenantId — axios merges URL query + params; never both
    if (!shouldAttachTenant(config.url || "")) return config;

    if (config.params && typeof config.params === "object") {
      if (config.params.tenantId == null) {
        config.params = { ...config.params, tenantId };
      }
    } else if (config.url) {
      config.url = appendTenantIdToUrl(config.url, tenantId);
    }

    return config;
  });
}
