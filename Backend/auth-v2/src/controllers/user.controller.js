import * as userService from '../services/user.service.js';
import { sendSuccess, sendPaginatedSuccess, parsePagination } from '../lib/http-response.js';
import { getScopedTenantId } from '../lib/tenant-scope.js';

export async function list(req, res) {
  const tenantId = getScopedTenantId(req);
  const pagination = parsePagination(req.query);
  const { items, total } = await userService.listUsers(
    tenantId,
    {
      ...pagination,
      search: req.query.search,
      status: req.query.status,
      source: req.query.source,
    },
    req
  );
  return sendPaginatedSuccess(res, {
    items,
    total,
    page: pagination.page,
    limit: pagination.limit,
    searchQuery: req.query.search,
  });
}

export async function get(req, res) {
  const tenantId = getScopedTenantId(req);
  const data = await userService.getUser(tenantId, req.params.id, req);
  return sendSuccess(res, data);
}

export async function create(req, res) {
  const tenantId = getScopedTenantId(req);
  const data = await userService.createUser(tenantId, req.body, req);
  return sendSuccess(res, data, 201);
}

export async function update(req, res) {
  const tenantId = getScopedTenantId(req);
  const data = await userService.updateUser(tenantId, req.params.id, req.body, req);
  return sendSuccess(res, data);
}

export async function remove(req, res) {
  const tenantId = getScopedTenantId(req);
  await userService.deleteUser(tenantId, req.params.id, req);
  return sendSuccess(res, { deleted: true });
}
