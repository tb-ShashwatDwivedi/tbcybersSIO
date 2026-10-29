import * as profileRepo from '../repositories/profile.repository.js';
import * as roleRepo from '../repositories/role.repository.js';
import * as permissionRepo from '../repositories/permission.repository.js';
import { NotFoundError, ValidationError } from '../lib/app-error.js';
import { IAM_PRODUCT_CODE } from '../config/constants.js';
import { assertProductCatalogAdmin } from '../lib/product-catalog-admin.js';
import { assertNotOpenApiPlaceholder } from '../lib/openapi-placeholder.js';
import { extractPaginatedRows } from '../lib/pagination.js';
import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

async function resolveProductById(productId) {
  if (productId == null || productId === '') return null;
  const products = await permissionRepo.listProducts();
  const found = products.find((p) => p.id === productId);
  if (!found) throw new ValidationError('productId is invalid');
  return found;
}

async function assertValidProductId(productId) {
  const found = await resolveProductById(productId);
  return found?.id ?? null;
}

async function assertProfileProductAdmin(req, productId, action = 'create') {
  const product = await resolveProductById(productId);
  const productCode = product?.code ?? IAM_PRODUCT_CODE;
  await assertProductCatalogAdmin(req, productCode, 'profile', action);
}

async function assertValidRoleIds(tenantId, roleIds) {
  if (!roleIds?.length) return [];
  const unique = [...new Set(roleIds)];
  const roles = await roleRepo.findRolesByIds(tenantId, unique);
  if (roles.length !== unique.length) {
    throw new ValidationError('One or more roleIds are invalid');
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

  const productId = await assertValidProductId(data.productId);
  await assertProfileProductAdmin(req, data.productId);
  const roleIds = data.roleIds ? await assertValidRoleIds(tenantId, data.roleIds) : null;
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

  if (data.productId !== undefined) {
    await assertValidProductId(data.productId);
    await assertProfileProductAdmin(req, data.productId, 'update');
  } else {
    await assertProfileProductAdmin(req, existing.product_id, 'update');
  }

  const profile = await profileRepo.updateProfile(tenantId, profileId, data);
  if (!profile) throw new NotFoundError('Profile not found');

  if (data.roleIds !== undefined) {
    const roleIds = await assertValidRoleIds(tenantId, data.roleIds);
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
  await assertProductCatalogAdmin(req, existing.product_code ?? IAM_PRODUCT_CODE, 'profile', 'delete');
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
