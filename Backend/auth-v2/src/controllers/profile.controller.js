import * as profileService from '../services/profile.service.js';
import { sendSuccess, sendPaginatedSuccess, parsePagination } from '../lib/http-response.js';

export async function list(req, res) {
  const pagination = parsePagination(req.query);
  const { items, total } = await profileService.listProfiles(req.tenantId, { ...pagination, search: req.query.search });
  return sendPaginatedSuccess(res, {
    items,
    total,
    page: pagination.page,
    limit: pagination.limit,
    searchQuery: req.query.search,
  });
}

export async function get(req, res) {
  const data = await profileService.getProfile(req.tenantId, req.params.id);
  return sendSuccess(res, data);
}

export async function create(req, res) {
  const data = await profileService.createProfile(req.tenantId, req.body, req);
  return sendSuccess(res, data, 201);
}

export async function update(req, res) {
  const data = await profileService.updateProfile(req.tenantId, req.params.id, req.body, req);
  return sendSuccess(res, data);
}

export async function remove(req, res) {
  await profileService.deleteProfile(req.tenantId, req.params.id);
  return sendSuccess(res, { deleted: true });
}
