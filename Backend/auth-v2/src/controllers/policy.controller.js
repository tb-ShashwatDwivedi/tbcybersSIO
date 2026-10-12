import * as policyService from '../services/policy.service.js';
import { sendSuccess, sendPaginatedSuccess, parsePagination } from '../lib/http-response.js';
import { getScopedTenantId } from '../lib/tenant-scope.js';

export async function list(req, res) {
  const pagination = parsePagination(req.query);
  const { items, total } = await policyService.listPolicies(getScopedTenantId(req), {
    ...pagination,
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
  const data = await policyService.getPolicy(getScopedTenantId(req), req.params.id);
  return sendSuccess(res, data);
}

export async function create(req, res) {
  const data = await policyService.createPolicy(getScopedTenantId(req), req.body, req);
  return sendSuccess(res, data, 201);
}

export async function update(req, res) {
  const data = await policyService.updatePolicy(getScopedTenantId(req), req.params.id, req.body, req);
  return sendSuccess(res, data);
}

export async function remove(req, res) {
  await policyService.deletePolicy(getScopedTenantId(req), req.params.id, req);
  return sendSuccess(res, { deleted: true });
}
