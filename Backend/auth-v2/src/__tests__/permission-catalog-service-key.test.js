import { jest } from '@jest/globals';
import crypto from 'crypto';

const query = jest.fn();

jest.unstable_mockModule('../config/env.js', () => ({
  env: {
    pgSchema: 'cybersio',
    permissionCatalogServiceApiKey: 'test-secret-key-32chars-minimum!!',
  },
}));
jest.unstable_mockModule('../database/pool.js', () => ({ query }));
jest.unstable_mockModule('../logger/logger.js', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

const {
  isPermissionCatalogCreateRequest,
  isValidPermissionCatalogServiceKey,
  tryPermissionCatalogServiceKeyAuth,
} = await import('../lib/permission-catalog-service-key.js');

describe('permission catalog service key', () => {
  beforeEach(() => {
    query.mockReset();
    process.env.PLATFORM_TENANT_SLUG = 'platform';
  });

  test('matches POST catalog and role provision paths', () => {
    expect(isPermissionCatalogCreateRequest({ method: 'POST', path: '/permissions' })).toBe(true);
    expect(isPermissionCatalogCreateRequest({ method: 'POST', path: '/permission' })).toBe(true);
    expect(isPermissionCatalogCreateRequest({ method: 'POST', path: '/permissions/batch' })).toBe(true);
    expect(isPermissionCatalogCreateRequest({ method: 'POST', path: '/permissions/seed' })).toBe(true);
    expect(isPermissionCatalogCreateRequest({ method: 'POST', path: '/roles/by-permission-keys' })).toBe(
      true
    );
    expect(isPermissionCatalogCreateRequest({ method: 'GET', path: '/permissions' })).toBe(false);
  });

  test('validates key with timing-safe compare', () => {
    expect(isValidPermissionCatalogServiceKey('test-secret-key-32chars-minimum!!')).toBe(true);
    expect(isValidPermissionCatalogServiceKey('wrong')).toBe(false);
  });

  test('sets service auth context when platform tenant exists', async () => {
    query.mockResolvedValue({ rows: [{ id: 'tenant-platform' }] });
    const req = {
      method: 'POST',
      path: '/permissions',
      headers: { 'x-auth-v2-service-key': 'test-secret-key-32chars-minimum!!' },
    };
    const ok = await tryPermissionCatalogServiceKeyAuth(req);
    expect(ok).toBe(true);
    expect(req.serviceKeyAuth).toBe(true);
    expect(req.tenantId).toBe('tenant-platform');
    expect(req.user.username).toBe('service:permission-catalog');
  });
});