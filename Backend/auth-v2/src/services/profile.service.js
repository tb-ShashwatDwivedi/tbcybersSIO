import * as profileRepo from '../repositories/profile.repository.js';
import * as roleRepo from '../repositories/role.repository.js';
import { NotFoundError, ValidationError } from '../lib/app-error.js';
import { CYBERSIO_PRODUCT_CODE } from '../config/constants.js';
import { assertProductCatalogAdmin } from '../lib/product-catalog-admin.js';
import { assertNotOpenApiPlaceholder } from '../lib/openapi-placeholder.js';
import { resolveProductId } from '../lib/resolve-product-id.js';
import { extractPaginatedRows } from '../lib/pagination.js';
import { query } from '../database/pool.js';
import { env } from '../config/env.js';
import * as permissionRepo from '../repositories/permission.repository.js';
import { assertRoleIdsExcludeSuperAdmin } from '../lib/platform-super-admin.js';

const SCHEMA = env.pgSchema;

async function assertProfileProductAdmin(req, productId, action = 'create') {
  const products = await permissionRepo.listProducts();
  const product = products.find((p) => p.id === productId);
  const productCode = product?.code ?? CYBERSIO_PRODUCT_CODE;
  await assertProductCatalogAdmin(req, productCode, 'profile', action);
}

async function assertValidRoleIds(tenantId, roleIds, profileProductId) {
  if (!roleIds?.length) return [];
  const unique = [...new Set(roleIds)];
  await assertRoleIdsExcludeSuperAdmin(tenantId, unique);
  const roles = await roleRepo.findRolesByIds(tenantId, unique);
  if (roles.length !== unique.length) {
    throw new ValidationError('One or more roleIds are invalid');
  }
  if (profileProductId) {
    const mismatch = roles.find((r) => r.product_id !== profileProductId);
    if (mismatch) {
      throw new ValidationError('roleIds must belong to the same productId as the profile');
    }
  }
  return unique;
}

async function assertValidUserIds(tenantId, userIds) {
  if (!userIds?.length) return [];
  const unique = [...new Set(userIds)];
  const result = await query(
    `SELECT id FROM ${SCHEMA}.users WHERE tenant_id = $1 AND id = ANY($2::uuid[]) AND deleted_at IS NULL`,
    [tenantId, unique]
  );
  if (result.rows.length !== unique.length) {
    throw new ValidationError('One or more userIds are invalid');
  }
  return unique;
}

export async function listProfiles(tenantId, filters) {
  const rows = await profileRepo.listProfiles(tenantId, filters);
  return extractPaginatedRows(rows);
}

export async function getProfile(tenantId, profileId) {
  const profile = await profileRepo.findById(tenantId, profileId);
  if (!profile) throw new NotFoundError('Profile not found');
  const roles = await profileRepo.getProfileRoles(tenantId, profileId);
  const users = await profileRepo.getProfileUsers(tenantId, profileId);
  return { ...profile, roles, users };
}

export async function createProfile(tenantId, data, req) {
  if (!data.name) throw new ValidationError('name is required');
  assertNotOpenApiPlaceholder('name', data.name);
  if (data.description != null) assertNotOpenApiPlaceholder('description', data.description);

  const productId = await resolveProductId(data, { required: true });
  await assertProfileProductAdmin(req, productId);
  const roleIds = data.roleIds ? await assertValidRoleIds(tenantId, data.roleIds, productId) : null;
  const userIds = data.userIds ? await assertValidUserIds(tenantId, data.userIds) : null;

  const profile = await profileRepo.createProfile(tenantId, {
    ...data,
    productId,
  });

  if (roleIds) {
    await profileRepo.setProfileRoles(tenantId, profile.id, roleIds, req.user?.id);
  }
  if (userIds) {
    await profileRepo.setProfileUsers(profile.id, userIds, req.user?.id);
  }

  return getProfile(tenantId, profile.id);
}

export async function updateProfile(tenantId, profileId, data, req) {
  if (data.name != null) assertNotOpenApiPlaceholder('name', data.name);
  if (data.description != null) assertNotOpenApiPlaceholder('description', data.description);

  const existing = await profileRepo.findById(tenantId, profileId);
  if (!existing) throw new NotFoundError('Profile not found');

  if (data.productId !== undefined || data.product_id !== undefined) {
    const productId = await resolveProductId(data, { required: true });
    await assertProfileProductAdmin(req, productId, 'update');
    data.productId = productId;
  } else {
    await assertProfileProductAdmin(req, existing.product_id, 'update');
  }

  const profile = await profileRepo.updateProfile(tenantId, profileId, data);
  if (!profile) throw new NotFoundError('Profile not found');

  if (data.roleIds !== undefined) {
    const profileProductId =
      data.productId !== undefined ? data.productId : existing.product_id;
    const roleIds = await assertValidRoleIds(tenantId, data.roleIds, profileProductId);
    await profileRepo.setProfileRoles(tenantId, profileId, roleIds, req.user?.id);
  }
  if (data.userIds !== undefined) {
    const userIds = await assertValidUserIds(tenantId, data.userIds);
    await profileRepo.setProfileUsers(profileId, userIds, req.user?.id);
  }

  return getProfile(tenantId, profileId);
}

export async function deleteProfile(tenantId, profileId, req) {
  const existing = await profileRepo.findById(tenantId, profileId);
  if (!existing) throw new NotFoundError('Profile not found');
  await assertProductCatalogAdmin(req, existing.product_code ?? CYBERSIO_PRODUCT_CODE, 'profile', 'delete');
  const deleted = await profileRepo.deleteProfile(tenantId, profileId);
  if (!deleted) throw new NotFoundError('Profile not found');
}

export async function assignUserProfiles(tenantId, userId, profileIds, assignedBy, client = null) {
  const unique = [...new Set(profileIds || [])];
  if (unique.length) {
    const found = await profileRepo.findProfilesByIds(tenantId, unique, client);
    if (found.length !== unique.length) {
      throw new ValidationError('One or more profileIds are invalid');
    }
  }
  await profileRepo.setUserProfiles(tenantId, userId, unique, assignedBy, client);
}
