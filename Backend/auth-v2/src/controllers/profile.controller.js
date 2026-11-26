import * as profileService from '../services/profile.service.js';
import { sendSuccess, sendPaginatedSuccess, parsePagination } from '../lib/http-response.js';
import { getScopedTenantId } from '../lib/tenant-scope.js';
import { resolveListProductFilter } from '../lib/resolve-product-id.js';

export async function list(req, res) {
  const pagination = parsePagination(req.query);
  const productId = await resolveListProductFilter(req.query);
  const { items, total } = await profileService.listProfiles(getScopedTenantId(req), {
    ...pagination,
    search: req.query.search,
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
  const data = await profileService.getProfile(getScopedTenantId(req), req.params.id);
  return sendSuccess(res, data);
}

export async function create(req, res) {
  const data = await profileService.createProfile(getScopedTenantId(req), req.body, req);
  return sendSuccess(res, data, 201);
}

export async function update(req, res) {
  const data = await profileService.updateProfile(getScopedTenantId(req), req.params.id, req.body, req);
  return sendSuccess(res, data);
}

export async function remove(req, res) {
  await profileService.deleteProfile(getScopedTenantId(req), req.params.id, req);
  return sendSuccess(res, { deleted: true });
}
