import * as roleService from '../services/role.service.js';
import { sendSuccess, sendPaginatedSuccess, parsePagination } from '../lib/http-response.js';
import { getScopedTenantId } from '../lib/tenant-scope.js';
import { resolveListProductFilter } from '../lib/resolve-product-id.js';

const tenantIdFrom = (req) => getScopedTenantId(req);

export async function list(req, res) {
  const pagination = parsePagination(req.query);
  const productId = await resolveListProductFilter(req.query);
  const { items, total } = await roleService.listRoles(tenantIdFrom(req), {
    ...pagination,
    search: req.query.search,
    status: req.query.status,
    productId,
  });
  return sendPaginatedSuccess(res, {
    items,
    total,
    page: pagination.page,
    limit: pagination.limit,
    searchQuery: req.query.search,
  });
}

export async function get(req, res) {
  const data = await roleService.getRole(tenantIdFrom(req), req.params.id, req);
  return sendSuccess(res, data);
}

export async function create(req, res) {
  const data = await roleService.createRole(tenantIdFrom(req), req.body, req);
  return sendSuccess(res, data, 201);
}

/** POST /roles/by-permission-keys — fans out to all tenants; productName + permissionKeys in body. */
export async function createWithPermissionKeys(req, res) {
  const data = await roleService.createRoleWithPermissionKeysAllTenants(req.body, req);
  return sendSuccess(res, data, 201);
}

export async function update(req, res) {
  const data = await roleService.updateRole(tenantIdFrom(req), req.params.id, req.body, req);
  return sendSuccess(res, data);
}

export async function remove(req, res) {
  await roleService.deleteRole(tenantIdFrom(req), req.params.id, req);
  return sendSuccess(res, { deleted: true });
}
