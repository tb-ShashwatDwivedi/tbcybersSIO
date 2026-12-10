import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Loader2 } from "lucide-react";
import { getData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { useRbacTenant } from "../../../context/RbacTenantContext";
import { IAM_PRODUCT_CODE } from "../../../constants/iam";
import { API_NOTICE_TEXT_CLASS } from "../../../utils/apiNotice";
import {
  canUncheckPermissionKey,
  NODE_DISCOVERY_START_AUTO_ASSIGN_HINT,
  expandRolePermissionKeys,
  isPermissionKeyRequired,
  minimalExplicitGrantKeys,
  selectedPermissionKeysAfterCheck,
  selectedPermissionKeysAfterUncheck,
} from "@tb/cybersio-platform-shared";

const ACTION_ORDER = ["create", "read", "update", "delete", "execute", "connect", "deploy", "rotate"];

/** Match auth-v2: cybersio.tenant.* is SUPER_ADMIN-only — hide from custom role picker. */
function isAssignableToCustomRole(permission) {
  const product = String(permission?.product_code || "").trim().toLowerCase();
  const resource = String(permission?.resource_code || "").trim().toLowerCase();
  return !(product === IAM_PRODUCT_CODE && resource === "tenant");
}

function formatAction(code) {
  if (!code) return "—";
  return String(code).charAt(0).toUpperCase() + String(code).slice(1).toLowerCase();
}

function permissionActionLabel(permission) {
  if (permission?.permission_key === "cybersio.report.export") return "Export";
  if (permission?.permission_key === "cybersio.report.create") return "Export";
  return formatAction(permission?.action_code);
}

function groupPermissions(permissions) {
  const products = new Map();

  permissions
    .filter((p) => p.is_enabled !== false && isAssignableToCustomRole(p))
    .forEach((permission) => {
      const productKey = permission.product_code || "other";
      if (!products.has(productKey)) {
        products.set(productKey, {
          key: productKey,
          code: permission.product_code,
          name: permission.product_name || permission.product_code || "Other",
          resources: new Map(),
        });
      }

      const product = products.get(productKey);
      const resourceKey = permission.resource_code || "other";
      if (!product.resources.has(resourceKey)) {
        product.resources.set(resourceKey, {
          key: resourceKey,
          code: permission.resource_code,
          name: permission.resource_name || permission.resource_code || "Other",
          permissions: [],
        });
      }

      product.resources.get(resourceKey).permissions.push(permission);
    });

  return [...products.values()]
    .map((product) => ({
      ...product,
      resources: [...product.resources.values()]
        .map((resource) => ({
          ...resource,
          permissions: [...resource.permissions].sort((a, b) => {
            const ai = ACTION_ORDER.indexOf(String(a.action_code || "").toLowerCase());
            const bi = ACTION_ORDER.indexOf(String(b.action_code || "").toLowerCase());
            return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
          }),
        }))
        .sort((a, b) => String(a.name).localeCompare(String(b.name))),
    }))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

function Checkbox({ checked, onChange, disabled, label, className = "" }) {
  return (
    <label
      className={`flex min-w-0 cursor-pointer items-start gap-2 ${disabled ? "cursor-not-allowed opacity-60" : ""} ${className}`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
      />
      <span className="min-w-0 flex-1">{label}</span>
    </label>
  );
}

export default function PermissionPicker({
  value = [],
  onChange,
  disabled = false,
  error = "",
  required = false,
  productCodeFilter = "",
}) {
  const [permissions, setPermissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [expandedProducts, setExpandedProducts] = useState(new Set());
  const [expandedResources, setExpandedResources] = useState(new Set());

  const selectedIds = useMemo(() => new Set(value), [value]);
  const { tenantRevision } = useRbacTenant();

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setLoadError("");
      try {
        const res = await getData(`${Endpoints.PERMISSIONS}?all=true`);
        const list = Array.isArray(res?.data) ? res.data : [];
        if (!cancelled) setPermissions(list);
      } catch (err) {
        if (!cancelled) {
          setPermissions([]);
          setLoadError(err?.response?.data?.message || err?.message || "Failed to load permissions.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [tenantRevision]);

  const catalogPermissions = useMemo(() => {
    const filter = String(productCodeFilter || "").trim().toLowerCase();
    if (!filter) return permissions;
    return permissions.filter(
      (p) => String(p.product_code || "").trim().toLowerCase() === filter
    );
  }, [permissions, productCodeFilter]);

  const grouped = useMemo(() => groupPermissions(catalogPermissions), [catalogPermissions]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return grouped;

    return grouped
      .map((product) => {
        const productMatch = `${product.name} ${product.code}`.toLowerCase().includes(term);
        const resources = product.resources
          .map((resource) => {
            const resourceMatch = `${resource.name} ${resource.code}`.toLowerCase().includes(term);
            const permissionsInResource = resource.permissions.filter((p) => {
              const hay = `${p.permission_key} ${p.action_code} ${p.description}`.toLowerCase();
              return productMatch || resourceMatch || hay.includes(term);
            });
            if (!permissionsInResource.length) return null;
            return { ...resource, permissions: permissionsInResource };
          })
          .filter(Boolean);

        if (!resources.length) return null;
        return { ...product, resources };
      })
      .filter(Boolean);
  }, [grouped, search]);

  const permissionIdsForKeys = (keys) => {
    const byKey = new Map(
      permissions
        .filter((p) => p?.permission_key && p?.id)
        .map((p) => [p.permission_key, p.id])
    );
    return keys.map((k) => byKey.get(k)).filter(Boolean);
  };

  const selectedKeys = useMemo(
    () =>
      permissions
        .filter((p) => selectedIds.has(p.id))
        .map((p) => p.permission_key)
        .filter(Boolean),
    [permissions, selectedIds]
  );

  const togglePermission = (id) => {
    const perm = permissions.find((p) => p.id === id);
    const key = perm?.permission_key;
    if (!key) return;
    let nextKeys;
    if (selectedIds.has(id)) {
      if (!canUncheckPermissionKey(key, selectedKeys)) return;
      nextKeys = selectedPermissionKeysAfterUncheck(key, selectedKeys);
    } else {
      nextKeys = selectedPermissionKeysAfterCheck(key, selectedKeys);
    }
    onChange?.(permissionIdsForKeys(nextKeys));
  };

  const toggleMany = (ids, select) => {
    if (select) {
      let explicit = minimalExplicitGrantKeys(selectedKeys);
      for (const id of ids) {
        const key = permissions.find((p) => p.id === id)?.permission_key;
        if (key && !explicit.includes(key)) explicit.push(key);
      }
      onChange?.(permissionIdsForKeys(expandRolePermissionKeys(explicit)));
      return;
    }
    let explicit = minimalExplicitGrantKeys(selectedKeys);
    for (const id of ids) {
      const key = permissions.find((p) => p.id === id)?.permission_key;
      if (!key || !selectedIds.has(id)) continue;
      if (!canUncheckPermissionKey(key, selectedKeys)) continue;
      explicit = explicit.filter((k) => k !== key);
    }
    onChange?.(permissionIdsForKeys(expandRolePermissionKeys(explicit)));
  };

  const toggleProductExpand = (productKey) => {
    setExpandedProducts((prev) => {
      const next = new Set(prev);
      if (next.has(productKey)) next.delete(productKey);
      else next.add(productKey);
      return next;
    });
  };

  const toggleResourceExpand = (resourceKey) => {
    setExpandedResources((prev) => {
      const next = new Set(prev);
      if (next.has(resourceKey)) next.delete(resourceKey);
      else next.add(resourceKey);
      return next;
    });
  };

  const getResourceIds = (resource) => resource.permissions.map((p) => p.id);
  const getProductIds = (product) =>
    product.resources.flatMap((resource) => getResourceIds(resource));

  const countSelectedInProduct = (product) =>
    getProductIds(product).filter((id) => selectedIds.has(id)).length;

  const countSelectedInResource = (resource) =>
    getResourceIds(resource).filter((id) => selectedIds.has(id)).length;

  const showNodeDiscoveryStartHint = selectedKeys.includes("cybersio.node_discovery.start");

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
          Permissions
          {required ? <span className="ml-1 text-red-500">*</span> : null}
        </label>
        <span className="text-xs text-slate-500">{selectedIds.size} selected</span>
      </div>
      {productCodeFilter ? (
        <p className="text-xs text-slate-500">
          Showing {productCodeFilter} permissions only.
        </p>
      ) : null}

      {showNodeDiscoveryStartHint ? (
        <p
          className="rounded-lg border border-amber-200/80 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/25 dark:text-amber-100/90"
          role="note"
        >
          {NODE_DISCOVERY_START_AUTO_ASSIGN_HINT}
        </p>
      ) : null}

      <input
        type="text"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        disabled={disabled || loading}
        placeholder="Filter by product, resource, or permission…"
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900"
      />

      <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading permissions…
          </div>
        ) : loadError ? (
          <p className="px-4 py-6 text-sm text-red-600 dark:text-red-400">{loadError}</p>
        ) : filtered.length === 0 ? (
          <p className="px-4 py-6 text-sm text-slate-500">No permissions found.</p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filtered.map((product) => {
              const productOpen = expandedProducts.has(product.key);
              const productIds = getProductIds(product);
              const productSelected = countSelectedInProduct(product);
              const allProductSelected =
                productIds.length > 0 && productIds.every((id) => selectedIds.has(id));

              return (
                <div key={product.key}>
                  <div className="flex items-center gap-2 bg-slate-50 px-3 py-2.5 dark:bg-slate-900/50">
                    <button
                      type="button"
                      onClick={() => toggleProductExpand(product.key)}
                      className="rounded p-0.5 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
                      aria-label={productOpen ? "Collapse product" : "Expand product"}
                    >
                      {productOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </button>
                    <Checkbox
                      checked={allProductSelected}
                      disabled={disabled}
                      onChange={() => toggleMany(productIds, !allProductSelected)}
                      label={
                        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                          {product.name}
                          <span className="ml-2 text-xs font-normal text-slate-500">
                            ({productSelected}/{productIds.length})
                          </span>
                        </span>
                      }
                    />
                  </div>

                  {productOpen ? (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {product.resources.map((resource) => {
                        const resourceKey = `${product.key}::${resource.key}`;
                        const resourceOpen = expandedResources.has(resourceKey);
                        const resourceIds = getResourceIds(resource);
                        const resourceSelected = countSelectedInResource(resource);
                        const allResourceSelected =
                          resourceIds.length > 0 && resourceIds.every((id) => selectedIds.has(id));

                        return (
                          <div
                            key={resourceKey}
                            className="ml-4 border-l border-slate-200 pl-3 dark:border-slate-700"
                          >
                            <div className="flex items-center gap-2 py-2 pr-3">
                              <button
                                type="button"
                                onClick={() => toggleResourceExpand(resourceKey)}
                                className="rounded p-0.5 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
                                aria-label={resourceOpen ? "Collapse resource" : "Expand resource"}
                              >
                                {resourceOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                              </button>
                              <Checkbox
                                checked={allResourceSelected}
                                disabled={disabled}
                                onChange={() => toggleMany(resourceIds, !allResourceSelected)}
                                label={
                                  <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                                    {resource.name}
                                    <span className="ml-2 text-xs font-normal text-slate-500">
                                      ({resourceSelected}/{resourceIds.length})
                                    </span>
                                  </span>
                                }
                              />
                            </div>

                            {resourceOpen ? (
                              <div className="ml-4 grid grid-cols-1 gap-2 border-l border-slate-200 pb-3 pl-4 dark:border-slate-700 sm:grid-cols-2">
                                {resource.permissions.map((permission) => {
                                  const key = permission.permission_key;
                                  const requiredLock =
                                    key &&
                                    isPermissionKeyRequired(key, selectedKeys);
                                  return (
                                  <Checkbox
                                    key={permission.id}
                                    className="min-w-0"
                                    checked={selectedIds.has(permission.id)}
                                    disabled={disabled || requiredLock}
                                    onChange={() => togglePermission(permission.id)}
                                    label={
                                      <span className="block min-w-0 text-sm text-slate-700 dark:text-slate-300">
                                        <span className="font-medium">
                                          {permissionActionLabel(permission)}
                                          {requiredLock ? (
                                            <span className="ml-1.5 text-[10px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
                                              Required
                                            </span>
                                          ) : null}
                                        </span>
                                        <span
                                          className="mt-0.5 block truncate font-mono text-[11px] text-slate-500"
                                          title={permission.permission_key}
                                        >
                                          {permission.permission_key}
                                        </span>
                                      </span>
                                    }
                                  />
                                  );
                                })}
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {error ? <p className="text-sm text-red-500">{error}</p> : null}
    </div>
  );
}
