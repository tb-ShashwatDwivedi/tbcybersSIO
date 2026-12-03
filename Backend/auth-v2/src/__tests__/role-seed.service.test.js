import { jest } from '@jest/globals';

const repairOpenApiPlaceholderRoleNames = jest.fn();
const ensureTenantAdminRoles = jest.fn();
const syncPlatformSuperAdminPermissions = jest.fn();
const syncTenantAdminPermissions = jest.fn();
const seedDefaults = jest.fn();
const recordAudit = jest.fn();

jest.unstable_mockModule('../services/tenant.service.js', () => ({
  repairOpenApiPlaceholderRoleNames,
  ensureTenantAdminRoles,
  syncPlatformSuperAdminPermissions,
  syncTenantAdminPermissions,
}));
jest.unstable_mockModule('../database/seeds/defaults.js', () => ({ seedDefaults }));
jest.unstable_mockModule('../services/audit.service.js', () => ({ recordAudit }));
jest.unstable_mockModule('../repositories/role.repository.js', () => ({}));

const { seedSystemRoles } = await import('../services/role.service.js');

describe('role seed service', () => {
  const req = { tenantId: 't1', user: { id: 'u1' } };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('runs default steps without seedPlatform', async () => {
    const result = await seedSystemRoles({}, req);
    expect(repairOpenApiPlaceholderRoleNames).toHaveBeenCalled();
    expect(ensureTenantAdminRoles).toHaveBeenCalled();
    expect(syncPlatformSuperAdminPermissions).toHaveBeenCalled();
    expect(syncTenantAdminPermissions).toHaveBeenCalled();
    expect(seedDefaults).not.toHaveBeenCalled();
    expect(result).toEqual({
      repairPlaceholders: true,
      ensureTenantAdmins: true,
      syncPermissions: true,
      seedPlatform: false,
    });
  });

  test('seedPlatform opt-in', async () => {
    await seedSystemRoles({ seedPlatform: true }, req);
    expect(seedDefaults).toHaveBeenCalled();
  });
});