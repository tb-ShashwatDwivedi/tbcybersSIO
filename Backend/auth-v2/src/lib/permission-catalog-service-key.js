import crypto from 'crypto';
import { query } from '../database/pool.js';
import { env } from '../config/env.js';
import { logger } from '../logger/logger.js';

const SCHEMA = env.pgSchema;
const SERVICE_USER = 'service:permission-catalog';

/** Header for backend-to-backend permission catalog create. */
export const PERMISSION_CATALOG_SERVICE_KEY_HEADER = 'x-auth-v2-service-key';

// Intent: POST paths that accept PERMISSION_CATALOG_SERVICE_API_KEY instead of a user access token.
const CATALOG_WRITE_PATHS = new Set([
  '/permissions',
  '/permission',
  '/permissions/batch',
  '/permissions/seed',
  '/roles/by-permission-keys',
]);

export function isPermissionCatalogCreateRequest(req) {
  return req.method === 'POST' && CATALOG_WRITE_PATHS.has(req.path || '');
}

export function readServiceKeyFromRequest(req) {
  const raw =
    req.headers[PERMISSION_CATALOG_SERVICE_KEY_HEADER] ??
    req.headers['x-api-key'];
  return typeof raw === 'string' ? raw.trim() : '';
}

export function isValidPermissionCatalogServiceKey(provided) {
  const expected = env.permissionCatalogServiceApiKey;
  if (!expected || !provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Trust boundary: shared secret + POST catalog create only. Sets req.serviceKeyAuth and platform tenant context.
 * @returns {Promise<boolean>}
 */
export async function tryPermissionCatalogServiceKeyAuth(req) {
  if (!isPermissionCatalogCreateRequest(req)) {
    return false;
  }

  const key = readServiceKeyFromRequest(req);
  if (!key) {
    return false;
  }

  if (!isValidPermissionCatalogServiceKey(key)) {
    return false;
  }

  const slug = process.env.PLATFORM_TENANT_SLUG || 'platform';
  const res = await query(
    `SELECT id FROM ${SCHEMA}.tenants WHERE slug = $1 AND deleted_at IS NULL LIMIT 1`,
    [slug]
  );
  const tenantId = res.rows[0]?.id;
  if (!tenantId) {
    logger.warn('Permission catalog service key: platform tenant missing', { slug });
    return false;
  }

  req.serviceKeyAuth = true;
  req.tenantId = tenantId;
  req.user = {
    id: null,
    tenantId,
    username: SERVICE_USER,
    email: null,
    displayName: 'Permission catalog service',
    sessionId: null,
    mfaVerified: true,
  };

  logger.info('Permission catalog service key auth ok', {
    method: req.method,
    path: req.path,
    tenantId,
  });
  return true;
}