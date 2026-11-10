import { api as sharedApi, getBackendAPI } from "@tb/cybersio-platform-shared";
import { appendTenantIdToUrl, getActiveTenantId } from "../utils/tenantQuery";

// Use shared axios instance
const api = sharedApi;

const FALLBACK_API_BASE = "https://192.168.0.19:8080";

let cachedAPIBase = null;
let apiBaseInflight = null;

/** Shared getBackendAPI first, then localStorage, then fallback. */
export async function getAPIBase() {
  if (cachedAPIBase) return cachedAPIBase;
  if (!apiBaseInflight) {
    apiBaseInflight = (async () => {
      try {
        const fromShared = await getBackendAPI();
        if (fromShared) {
          cachedAPIBase = String(fromShared).replace(/\/$/, "");
          return cachedAPIBase;
        }
      } catch (_) {
        /* ignore */
      }
      try {
        const fromLocalStorage = localStorage.getItem("BACKEND_URL");
        if (fromLocalStorage) {
          cachedAPIBase = String(fromLocalStorage).replace(/\/$/, "");
          return cachedAPIBase;
        }
      } catch (_) {
        /* ignore */
      }
      cachedAPIBase = FALLBACK_API_BASE;
      return cachedAPIBase;
    })();
  }
  return apiBaseInflight;
}

/** @deprecated Use await getAPIBase() */
export const API_BASE = (() => {
  try {
    const fromLocalStorage = localStorage.getItem("BACKEND_URL");
    if (fromLocalStorage) return String(fromLocalStorage).replace(/\/$/, "");
  } catch (_) {
    /* ignore */
  }
  return FALLBACK_API_BASE;
})();

function normalizeProductName(productName) {
  return (productName || "").trim().toLowerCase();
}

export function mapLicensesToProductOptions(licenses, { activeOnly = true } = {}) {
  if (!Array.isArray(licenses)) return [];

  const seen = new Set();
  const options = [];

  for (const license of licenses) {
    if (activeOnly && license?.status !== "active") continue;

    const value = normalizeProductName(license?.product_name);
    if (!value || seen.has(value)) continue;

    seen.add(value);
    options.push({ value, label: value });
  }

  return options.sort((a, b) => a.label.localeCompare(b.label));
}

// Remove local interceptors; shared api handles tokens and refresh

// RBAC API functions
export const rbacAPI = {
  /** Active licensed products for role assignment dropdowns (legacy v1 license API). */
  getLicensedProducts: async (isAdmin = true) => {
    try {
      const backendUrl = ((await getBackendAPI()) || API_BASE).replace(/\/$/, "");
      // Legacy role create used open v1 licenses — not superadmin-gated v2.
      const endpoint = isAdmin ? "/api/v1/license/" : "/api/v1/license/my/licenses";
      const response = await api.get(`${backendUrl}${endpoint}`);
      const body = response?.data?.data ?? response?.data;
      const licenses = body?.licenses ?? response?.data?.licenses ?? [];
      return mapLicensesToProductOptions(licenses, { activeOnly: true });
    } catch (error) {
      const message =
        error?.response?.data?.message || "Failed to fetch licensed products";
      throw new Error(message);
    }
  },

  // Dropdown roles for selects
  getDropdownRoles: async () => {
    try {
      const response = await api.get(`${await getAPIBase()}/api/v1/rbac/dropdown-roles`);
      const roles = response?.data?.data?.roles || [];
      const options = Array.isArray(roles)
        ? roles.map((r) => ({
          value: r.role_name || "",
          label: r.role_name || "",
        }))
        : [];
      return options;
    } catch (error) {
      const message =
        error?.response?.data?.message || "Failed to fetch dropdown roles";
      throw new Error(message);
    }
  },
  /** Catalog permissions for role create/update (returns raw permission rows). */
  getCatalogPermissions: async () => {
    try {
      const response = await api.get(
        `${await getAPIBase()}/api/v1/rbac/catalog/permissions`
      );
      const perms =
        response?.data?.data?.permissions ??
        response?.data?.permissions ??
        [];
      return Array.isArray(perms) ? perms : [];
    } catch (error) {
      const message =
        error?.response?.data?.message ||
        "Failed to fetch catalog permissions";
      throw new Error(message);
    }
  },

  // Role management
  getRoles: async () => {
    try {
      const response = await api.get(`${await getAPIBase()}/api/v1/rbac/roles`);
      const roles = response?.data?.data?.roles || [];

      // Normalize roles to UI shape
      const normalized = Array.isArray(roles)
        ? roles.map((r) => ({
          id: r.name, // backend does not provide id; use unique name
          name: r.name || "",
          product: Array.isArray(r.product)
            ? r.product
            : r.product
              ? [r.product]
              : null,
          status: r.status || "inactive",
          description: r.description || null,
          createdat: r.created_at || null,
          updatedat: r.updated_at || null,
          permission_ids: Array.isArray(r.permission_ids)
            ? r.permission_ids.map((id) => Number(id)).filter((n) => !Number.isNaN(n))
            : [],
          // roles: optional; UI handles undefined/empty
        }))
        : [];

      return normalized;
    } catch (error) {
      const message = error?.response?.data?.message || "Failed to fetch roles";
      throw new Error(message);
    }
  },

  createRole: async (roleData) => {
    try {
      const response = await api.post(
        `${await getAPIBase()}/api/v1/rbac/roles`,
        roleData
      );
      return response.data;
    } catch (error) {
      const message = error?.response?.data?.message || "Failed to create role";
      throw new Error(message);
    }
  },

  updateRole: async (roleName, updates) => {
    try {
      const response = await api.put(
        `${await getAPIBase()}/api/v1/rbac/roles/${encodeURIComponent(roleName)}`,
        updates
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to update role");
    }
  },

  activateRole: async (roleName) => {
    try {
      const response = await api.patch(
        `${await getAPIBase()}/api/v1/rbac/roles/${encodeURIComponent(roleName)}/activate`
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to activate role");
    }
  },

  deactivateRole: async (roleName) => {
    try {
      const response = await api.patch(
        `${await getAPIBase()}/api/v1/rbac/roles/${encodeURIComponent(
          roleName
        )}/deactivate`
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to deactivate role");
    }
  },

  deleteRole: async (roleName) => {
    try {
      const response = await api.delete(
        `${await getAPIBase()}/api/v1/rbac/roles/${roleName}`
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to delete role");
    }
  },

  // User role management
  getUserRoles: async (userId) => {
    try {
      const response = await api.get(
        `${await getAPIBase()}/api/v1/rbac/users/${userId}/roles`
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to fetch user roles");
    }
  },

  assignUserRole: async (userId, role) => {
    try {
      const response = await api.post(
        `${await getAPIBase()}/api/v1/rbac/users/${userId}/roles`,
        { role }
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to assign role to user");
    }
  },

  removeUserRole: async (userId, role) => {
    try {
      const response = await api.delete(
        `${await getAPIBase()}/api/v1/rbac/users/${userId}/roles/${role}`
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to remove role from user");
    }
  },

  // Permission management
  getRolePermissions: async (role) => {
    try {
      const response = await api.get(
        `${await getAPIBase()}/api/v1/rbac/roles/${role}/permissions`
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to fetch role permissions");
    }
  },

  addPermission: async (permissionData) => {
    try {
      const response = await api.post(
        `${await getAPIBase()}/api/v1/rbac/permissions`,
        permissionData
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to add permission");
    }
  },

  removePermission: async (permissionData) => {
    try {
      const response = await api.delete(`${await getAPIBase()}/api/v1/rbac/permissions`, {
        data: permissionData,
      });
      return response.data;
    } catch (error) {
      throw new Error("Failed to remove permission");
    }
  },

  // Policy management
  getPolicies: async () => {
    try {
      const response = await api.get(`${await getAPIBase()}/api/v1/rbac/policies`);
      return response.data;
    } catch (error) {
      throw new Error("Failed to fetch policies");
    }
  },

  // Health check
  healthCheck: async () => {
    try {
      const response = await api.get(`${await getAPIBase()}/health`);
      return response.data;
    } catch (error) {
      throw new Error("Service health check failed");
    }
  },
  externalRoleMapping :async (mappingData)=>{
    try {
      const response = await api.post(
        `${await getAPIBase()}/api/v1/rbac/catalog/external-user-role-mappings`,
        mappingData
      );
      return response.data;
    } catch (error) {
      const message = error?.response?.data?.message || "Failed to create role";
      throw new Error(message);
    }

  },
  updateExternalRoleMapping : async(roleID , updates)=>{
    try {
      const response = await api.patch(
        `${await getAPIBase()}/api/v1/rbac/catalog/external-user-role-mappings/role/${roleID}`,
        updates
      );
      return response.data;
    } catch (error) {
      throw new Error("Failed to update role");
    }

  },

  /** Sync SSO user catalog roles (accepts catalog role ids in `roles`). */
  syncSsoUserCatalogRoles: async (payload) => {
    try {
      const response = await api.post(
        `${await getAPIBase()}/api/v1/rbac/catalog/sso-user-role-mappings/sync`,
        payload
      );
      return response.data;
    } catch (error) {
      const message =
        error?.response?.data?.message ||
        "Failed to sync SSO user catalog roles";
      throw new Error(message);
    }
  },

  /** DELETE ?external_user_id=&role_id= */
  deleteExternalRoleMapping: async (externalUserId, roleId) => {
    try {
      const response = await api.delete(
        `${await getAPIBase()}/api/v1/rbac/catalog/external-user-role-mappings`,
        {
          params: {
            external_user_id: externalUserId,
            role_id: roleId,
          },
        }
      );
      return response.data;
    } catch (error) {
      if (error?.response?.status === 404) {
        return null;
      }
      const message =
        error?.response?.data?.message ||
        "Failed to delete external user role mapping";
      throw new Error(message);
    }
  },
};

export default api;
