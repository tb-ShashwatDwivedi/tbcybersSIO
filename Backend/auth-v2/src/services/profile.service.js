import * as profileRepo from '../repositories/profile.repository.js';
import { NotFoundError, ValidationError } from '../lib/app-error.js';
import { extractPaginatedRows } from '../lib/pagination.js';

export async function listProfiles(tenantId, filters) {
  const rows = await profileRepo.listProfiles(tenantId, filters);
  return extractPaginatedRows(rows);
}

export async function getProfile(tenantId, profileId) {
  const profile = await profileRepo.findById(tenantId, profileId);
  if (!profile) throw new NotFoundError('Profile not found');
  return profile;
}

export async function createProfile(tenantId, data, req) {
  if (!data.name) throw new ValidationError('name is required');
  const profile = await profileRepo.createProfile(tenantId, data);
  if (data.roleIds) await profileRepo.setProfileRoles(tenantId, profile.id, data.roleIds, req.user?.id);
  if (data.userIds) await profileRepo.assignUsers(profile.id, data.userIds, req.user?.id);
  return profile;
}

export async function updateProfile(tenantId, profileId, data, req) {
  const profile = await profileRepo.updateProfile(tenantId, profileId, data);
  if (!profile) throw new NotFoundError('Profile not found');
  if (data.roleIds) await profileRepo.setProfileRoles(tenantId, profileId, data.roleIds, req.user?.id);
  if (data.userIds) await profileRepo.assignUsers(profileId, data.userIds, req.user?.id);
  return profile;
}

export async function deleteProfile(tenantId, profileId) {
  const deleted = await profileRepo.deleteProfile(tenantId, profileId);
  if (!deleted) throw new NotFoundError('Profile not found');
}
