import * as userService from '../services/user.service.js';
import { sendSuccess, sendPaginatedSuccess, parsePagination } from '../lib/http-response.js';

export async function list(req, res) {
  const pagination = parsePagination(req.query);
  const { items, total } = await userService.listUsers(req.tenantId, {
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
  const data = await userService.getUser(req.tenantId, req.params.id);
  return sendSuccess(res, data);
}

export async function create(req, res) {
  const data = await userService.createUser(req.tenantId, req.body, req);
  return sendSuccess(res, data, 201);
}

export async function update(req, res) {
  const data = await userService.updateUser(req.tenantId, req.params.id, req.body, req);
  return sendSuccess(res, data);
}

export async function remove(req, res) {
  await userService.deleteUser(req.tenantId, req.params.id, req);
  return sendSuccess(res, { deleted: true });
}
