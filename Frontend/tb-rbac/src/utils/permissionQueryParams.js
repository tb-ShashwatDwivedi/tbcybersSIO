/** GET /v2/api/permissions filters (status + product). */
export function permissionListQueryParams({ status, product }) {
  const params = {};
  if (status) params.status = status;
  if (product && product !== "all") params.product = product;
  return params;
}

export function slugifyPermissionResource(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function buildPermissionKeyPreview({ productCode, resourceCode, actionCode }) {
  const product = String(productCode || "").trim();
  const resource = slugifyPermissionResource(resourceCode);
  const action = String(actionCode || "").trim().toLowerCase();
  if (!product || !resource || !action) return "";
  return `${product}.${resource}.${action}`;
}
