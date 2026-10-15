import * as groupService from '../services/group.service.js';
import { sendSuccess, sendPaginatedSuccess, parsePagination } from '../lib/http-response.js';
import { getScopedTenantId } from '../lib/tenant-scope.js';

export async function list(req, res) {
  const pagination = parsePagination(req.query);
  const { items, total } = await groupService.listGroups(getScopedTenantId(req), {
    ...pagination,
    search: req.query.search,
    status: req.query.status,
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
  const data = await groupService.getGroup(getScopedTenantId(req), req.params.id);
  return sendSuccess(res, data);
}

export async function create(req, res) {
  const data = await groupService.createGroup(getScopedTenantId(req), req.body, req);
  return sendSuccess(res, data, 201);
}

export async function update(req, res) {
  const data = await groupService.updateGroup(getScopedTenantId(req), req.params.id, req.body, req);
  return sendSuccess(res, data);
}

export async function remove(req, res) {
  await groupService.deleteGroup(getScopedTenantId(req), req.params.id);
  return sendSuccess(res, { deleted: true });
}
