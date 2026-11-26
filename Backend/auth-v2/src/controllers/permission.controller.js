import * as permissionService from '../services/permission.service.js';
import * as permissionAdminService from '../services/permission-admin.service.js';
import { sendPaginatedSuccess, sendSuccess, parsePagination } from '../lib/http-response.js';
import { resolveListProductFilter } from '../lib/resolve-product-id.js';
import { parsePermissionIncludeDisabled } from '../lib/permission-list-query.js';

function parsePermissionsListLimit(query) {
  if (query.all === 'true') return 10000;
  const n = parseInt(query.limit ?? '15', 10);
  return Math.min(Math.max(Number.isFinite(n) ? n : 15, 1), 10000);
}

export async function list(req, res) {
  const pagination = parsePagination(req.query);
  const limit = parsePermissionsListLimit(req.query);
  const page = Math.max(parseInt(req.query.page ?? '0', 10) || 0, 0);
  const offset =
    req.query.all === 'true' ? 0 : req.query.offset != null ? Math.max(parseInt(req.query.offset, 10) || 0, 0) : page * limit;

  const productId = await resolveListProductFilter(req.query);
  const { items, total } = await permissionService.listPermissions({
    productId,
    search: req.query.search,
    limit,
    offset,
      includeDisabled: parsePermissionIncludeDisabled(req.query.status),
  });
  return sendPaginatedSuccess(res, {
    items,
    total,
    page: req.query.all === 'true' ? 0 : page,
    limit,
    searchQuery: req.query.search,
  });
}

export async function get(req, res) {
  const data = await permissionAdminService.getPermission(req.params.id);
  return sendSuccess(res, data);
}

export async function create(req, res) {
  const data = await permissionAdminService.createPermission(req.body, req);
  return sendSuccess(res, data, 201);
}

export async function createBulk(req, res) {
  const data = await permissionAdminService.createPermissionsBulk(req.body, req);
  const status = data.createdCount > 0 ? 201 : 400;
  return sendSuccess(res, data, status);
}

export async function update(req, res) {
  const data = await permissionAdminService.updatePermission(req.params.id, req.body, req);
  return sendSuccess(res, data);
}

export async function remove(req, res) {
  await permissionAdminService.deletePermission(req.params.id, req);
  return sendSuccess(res, { deleted: true });
}

export async function listActions(req, res) {
  const items = await permissionAdminService.listActions();
  return sendSuccess(res, { items });
}

export async function listProducts(req, res) {
  const items = await permissionAdminService.listProducts();
  return sendSuccess(res, { items });
}

export async function seedCatalog(req, res) {
  const data = await permissionAdminService.seedPermissionCatalog(req.body ?? {}, req);
  return sendSuccess(res, data);
}
