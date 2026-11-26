import { jest } from '@jest/globals';

const licenseRepo = {
  getLatestPlatformLicense: jest.fn(),
  countActiveAdminSeatUsers: jest.fn(),
  upsertPlatformLicense: jest.fn(),
  findProductByLegacyId: jest.fn(),
  insertProductLicense: jest.fn(),
  insertLicenseAudit: jest.fn(),
  listProductLicenses: jest.fn(),
  lockActivePlatformLicense: jest.fn(),
  incrementPlatformUsage: jest.fn(),
  getActivePlatformLicense: jest.fn(),
  getActiveProductLicenseByLegacyId: jest.fn(),
};

const query = jest.fn();

jest.unstable_mockModule('../repositories/license.repository.js', () => licenseRepo);
jest.unstable_mockModule('../database/pool.js', () => ({ query }));

const licenseService = await import('../services/license/license.service.js');
const enforcement = await import('../services/license/license-enforcement.service.js');

describe('license tenant scoping', () => {
  beforeEach(() => {
    Object.values(licenseRepo).forEach((fn) => fn.mockReset?.());
    query.mockReset();
  });

  test('getPlatformLicense replaces a negative stored admin count with the live count', async () => {
    const tenantA = '11111111-1111-1111-1111-111111111111';
    licenseRepo.getLatestPlatformLicense.mockResolvedValue({
      id: 'pl-1',
      current_admins: -1,
      max_admins: 5,
    });
    licenseRepo.countActiveAdminSeatUsers.mockResolvedValue(1);

    const result = await licenseService.getPlatformLicense(tenantA);

    expect(licenseRepo.countActiveAdminSeatUsers).toHaveBeenCalledWith(tenantA);
    expect(result.license.current_admins).toBe(1);
    expect(result.license.max_admins).toBe(5);
  });

  test('savePlatformLicense uses requested tenant id', async () => {
    const tenantA = '11111111-1111-1111-1111-111111111111';
    licenseRepo.getLatestPlatformLicense.mockResolvedValue(null);
    licenseRepo.upsertPlatformLicense.mockResolvedValue({
      id: 'pl-1',
      license_key: 'KEY',
      status: 'active',
    });
    licenseRepo.insertLicenseAudit.mockResolvedValue(undefined);

    const req = { user: { id: 'u1', username: 'sa' }, ip: '127.0.0.1' };
    await licenseService.savePlatformLicense(
      tenantA,
      { license_key: 'KEY', end_date: '2030-01-01', max_users: 5, max_assets: 10, max_admins: 2 },
      req
    );

    expect(licenseRepo.getLatestPlatformLicense).toHaveBeenCalledWith(tenantA);
    expect(licenseRepo.upsertPlatformLicense).toHaveBeenCalledWith(
      tenantA,
      expect.objectContaining({ license_key: 'KEY', max_users: 5 })
    );
  });

  test('createProductLicense stores row under tenant id', async () => {
    const tenantB = '22222222-2222-2222-2222-222222222222';
    const product = { id: 'prod-uuid', legacy_product_id: 1, name: 'SIEM', code: 'siem' };
    licenseRepo.findProductByLegacyId.mockResolvedValue(product);
    licenseRepo.insertProductLicense.mockResolvedValue({
      id: 'lic-1',
      license_key: 'ABCD1234',
      product_id: product.id,
      status: 'issued',
      metadata: {},
      storage_value: 0,
    });
    licenseRepo.insertLicenseAudit.mockResolvedValue(undefined);

    const req = { user: { id: 'u1' } };
    await licenseService.createProductLicense(
      tenantB,
      {
        product_id: 1,
        license_key: 'ABCD1234',
        end_date: '2030-06-01T00:00:00.000Z',
        eps_value: 100,
        storage_value: 10,
      },
      req
    );

    expect(licenseRepo.insertProductLicense).toHaveBeenCalledWith(
      tenantB,
      expect.objectContaining({ product_id: product.id, license_key: 'ABCD1234' })
    );
  });
});

describe('license seat enforcement', () => {
  beforeEach(() => {
    Object.values(licenseRepo).forEach((fn) => fn.mockReset?.());
    query.mockReset();
  });

  test('rejects new user assignment when max_users reached', async () => {
    const tenantId = 'tenant-1';
    licenseRepo.lockActivePlatformLicense.mockResolvedValue({
      id: 'pl-1',
      status: 'active',
      start_date: new Date(Date.now() - 86400000),
      end_date: new Date(Date.now() + 86400000 * 365),
      grace_days: 0,
      max_users: 1,
      max_admins: 5,
      current_users: 1,
      current_admins: 0,
    });
    query.mockResolvedValue({ rows: [{ name: 'VIEWER', has_admin_perm: false }] });

    await expect(
      enforcement.assertSeatAvailableForNewAssignment(tenantId, ['role-1'], { query })
    ).rejects.toMatchObject({ message: 'User license limit exceeded' });
    expect(licenseRepo.incrementPlatformUsage).not.toHaveBeenCalled();
  });

  test('increments admin seat when admin role assigned', async () => {
    const tenantId = 'tenant-1';
    licenseRepo.lockActivePlatformLicense.mockResolvedValue({
      id: 'pl-1',
      status: 'active',
      start_date: new Date(Date.now() - 86400000),
      end_date: new Date(Date.now() + 86400000 * 365),
      grace_days: 0,
      max_users: 10,
      max_admins: 5,
      current_users: 2,
      current_admins: 1,
    });
    query.mockResolvedValue({ rows: [{ name: 'TENANT_ADMIN', has_admin_perm: true }] });
    licenseRepo.incrementPlatformUsage.mockResolvedValue(undefined);

    await enforcement.assertSeatAvailableForNewAssignment(tenantId, ['role-admin'], { query });

    expect(licenseRepo.incrementPlatformUsage).toHaveBeenCalledWith(
      tenantId,
      'pl-1',
      { adminDelta: 1, userDelta: 0 },
      { query }
    );
  });

  test('product check uses the tenant active product license', async () => {
    const tenantId = 'tenant-1';
    const window = {
      start_date: new Date(Date.now() - 86400000),
      end_date: new Date(Date.now() + 86400000),
      grace_days: 0,
      enforcement_mode: 'hard',
    };
    licenseRepo.getActivePlatformLicense.mockResolvedValue({ status: 'active', ...window });
    licenseRepo.getActiveProductLicenseByLegacyId.mockResolvedValue({
      id: 'lic-1',
      legacy_product_id: 5,
      license_key: 'PROBE',
      status: 'active',
      ...window,
    });

    const result = await enforcement.checkProductAccess(tenantId, 5);
    expect(result.allowed).toBe(true);
    expect(result.license.product_id).toBe(5);
    expect(licenseRepo.getActiveProductLicenseByLegacyId).toHaveBeenCalledWith(tenantId, 5);
  });

  test('delete releases a user seat', async () => {
    licenseRepo.lockActivePlatformLicense.mockResolvedValue({ id: 'pl-1' });
    query.mockResolvedValue({ rows: [{ name: 'VIEWER', has_admin_perm: false }] });
    await enforcement.releaseSeatOnUserDelete('tenant-1', ['role-1'], { query });
    expect(licenseRepo.incrementPlatformUsage).toHaveBeenCalledWith(
      'tenant-1',
      'pl-1',
      { adminDelta: 0, userDelta: -1 },
      { query }
    );
  });
});
