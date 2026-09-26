import * as scopeService from '../services/scope.service.js';
import { sendSuccess, sendPaginatedSuccess, parsePagination } from '../lib/http-response.js';

export async function list(req, res) {
  const pagination = parsePagination(req.query);
  const { items, total } = await scopeService.listScopes(req.tenantId, {
    ...pagination,
    productId: req.query.productId,
    scopeType: req.query.type,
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
  const data = await scopeService.getScope(req.tenantId, req.params.id);
  return sendSuccess(res, data);
}

export async function create(req, res) {
  const data = await scopeService.createScope(req.tenantId, req.body);
  return sendSuccess(res, data, 201);
}

export async function update(req, res) {
  const data = await scopeService.updateScope(req.tenantId, req.params.id, req.body);
  return sendSuccess(res, data);
}

export async function remove(req, res) {
  await scopeService.deleteScope(req.tenantId, req.params.id);
  return sendSuccess(res, { deleted: true });
}
