import { jest } from '@jest/globals';

const repoCreateRole = jest.fn();
const findEnabledPermissionsByKeys = jest.fn();
const findPermissionIdsForProduct = jest.fn();
const findPermissionKeysByIds = jest.fn();
const findByName = jest.fn();
const setRolePermissions = jest.fn();
const getRolePermissions = jest.fn();
const findById = jest.fn();
const recordAudit = jest.fn();
const listActiveTenantIds = jest.fn();
const findProductByName = jest.fn();

jest.unstable_mockModule('../repositories/role.repository.js', () => ({
  createRole: repoCreateRole,
  findEnabledPermissionsByKeys,
  findPermissionIdsForProduct,
  findPermissionKeysByIds,
  findByName,
  setRolePermissions,
  getRolePermissions,
  findById,
}));
jest.unstable_mockModule('../repositories/tenant.repository.js', () => ({ listActiveTenantIds }));
jest.unstable_mockModule('../repositories/permission.repository.js', () => ({
  findProductByName,
  listProducts: jest.fn().mockResolvedValue([{ id: 'prod-1', name: 'tbPAM' }]),
}));
jest.unstable_mockModule('../services/audit.service.js', () => ({ recordAudit }));

const { createRoleWithPermissionKeysAllTenants } = await import('../services/role.service.js');
const { ValidationError } = await import('../lib/app-error.js');

describe('createRoleWithPermissionKeysAllTenants', () => {
  const req = { user: { id: null } };

  beforeEach(() => {
    jest.clearAllMocks();
    findProductByName.mockResolvedValue({ id: 'prod-1', name: 'tbPAM' });
    findEnabledPermissionsByKeys.mockResolvedValue([
      { id: 'p1', permission_key: 'cybersio.user.read' },
    ]);
    findPermissionIdsForProduct.mockResolvedValue(['p1']);
    findPermissionKeysByIds.mockResolvedValue(['cybersio.user.read']);
    listActiveTenantIds.mockResolvedValue(['tenant-a', 'tenant-b']);
    findByName.mockResolvedValue(null);
    repoCreateRole.mockResolvedValue({ id: 'role-1', name: 'Ops' });
    findById.mockResolvedValue({ id: 'role-1', name: 'Ops' });
    getRolePermissions.mockResolvedValue([]);
    recordAudit.mockResolvedValue(undefined);
  });

  test('creates role in each tenant', async () => {
    const result = await createRoleWithPermissionKeysAllTenants(
      {
        name: 'Ops',
        productName: 'tbPAM',
        permissionKeys: ['cybersio.user.read'],
      },
      req
    );
    expect(result.created).toHaveLength(2);
    expect(result.tenantCount).toBe(2);
    expect(repoCreateRole).toHaveBeenCalledTimes(2);
  });

  test('rejects unknown permission keys with 400 validation message', async () => {
    findEnabledPermissionsByKeys.mockResolvedValue([]);
    await expect(
      createRoleWithPermissionKeysAllTenants(
        { name: 'Ops', productName: 'tbPAM', permissionKeys: ['missing.key.read'] },
        req
      )
    ).rejects.toMatchObject({
      message: 'Unknown or disabled permission keys: missing.key.read',
    });
    expect(repoCreateRole).not.toHaveBeenCalled();
  });

  test('rejects unknown product name', async () => {
    findProductByName.mockResolvedValue(null);
    await expect(
      createRoleWithPermissionKeysAllTenants(
        { name: 'Ops', productName: 'No Such Product', permissionKeys: ['cybersio.user.read'] },
        req
      )
    ).rejects.toBeInstanceOf(ValidationError);
    expect(repoCreateRole).not.toHaveBeenCalled();
  });
});