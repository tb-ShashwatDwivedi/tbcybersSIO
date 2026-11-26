import { jest } from '@jest/globals';

const findProductByCode = jest.fn();
const findByKey = jest.fn();
const upsertResource = jest.fn();
const ensureAction = jest.fn();
const createPermission = jest.fn();
const findById = jest.fn();
const updatePermission = jest.fn();
const deletePermission = jest.fn();
const recordAudit = jest.fn();

jest.unstable_mockModule('../repositories/permission.repository.js', () => ({
  findProductByCode,
  findByKey,
  upsertResource,
  ensureAction,
  createPermission,
  findById,
  updatePermission,
  deletePermission,
  listActions: jest.fn(),
  listProducts: jest.fn(),
}));

jest.unstable_mockModule('../services/audit.service.js', () => ({
  recordAudit,
}));

jest.unstable_mockModule('../lib/product-catalog-admin.js', () => ({
  assertProductCatalogAdmin: jest.fn().mockResolvedValue(undefined),
}));

const syncPlatformSuperAdminPermissions = jest.fn();
const syncTenantAdminPermissions = jest.fn();

jest.unstable_mockModule('../services/tenant.service.js', () => ({
  syncPlatformSuperAdminPermissions,
  syncTenantAdminPermissions,
}));

const {
  createPermission: createPermissionService,
  createPermissionsBulk: createPermissionsBulkService,
  updatePermission: updatePermissionService,
  deletePermission: deletePermissionService,
  getPermission: getPermissionService,
} = await import('../services/permission-admin.service.js');
const { ConflictError, NotFoundError, ValidationError } = await import('../lib/app-error.js');

describe('permission-admin.service', () => {
  const req = { tenantId: 'tenant-1', user: { id: 'actor-1' } };

  beforeEach(() => {
    jest.clearAllMocks();
    recordAudit.mockResolvedValue(undefined);
    syncPlatformSuperAdminPermissions.mockResolvedValue(undefined);
    syncTenantAdminPermissions.mockResolvedValue(undefined);
  });

  test('createPermission rejects unknown product', async () => {
    findProductByCode.mockResolvedValue(null);
    await expect(
      createPermissionService(
        { productCode: 'nope', resourceCode: 'user', actionCode: 'read' },
        req
      )
    ).rejects.toBeInstanceOf(ValidationError);
  });

  test('createPermission rejects duplicate key', async () => {
    findProductByCode.mockResolvedValue({ id: 'prod-1', code: 'cybersio' });
    findByKey.mockResolvedValue({ id: 'perm-1' });
    await expect(
      createPermissionService(
        { productCode: 'cybersio', resourceCode: 'user', actionCode: 'read' },
        req
      )
    ).rejects.toBeInstanceOf(ConflictError);
  });

  test('createPermission records PERMISSION_CREATED audit', async () => {
    findProductByCode.mockResolvedValue({ id: 'prod-1', code: 'cybersio' });
    findByKey.mockResolvedValue(null);
    upsertResource.mockResolvedValue('res-1');
    ensureAction.mockResolvedValue('act-1');
    createPermission.mockResolvedValue({
      id: 'perm-1',
      permission_key: 'cybersio.custom.read',
    });

    await createPermissionService(
      {
        productCode: 'cybersio',
        resourceCode: 'custom',
        actionCode: 'read',
        description: 'Read custom',
      },
      req
    );

    expect(createPermission).toHaveBeenCalledWith(
      expect.objectContaining({
        permissionKey: 'cybersio.custom.read',
      })
    );
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'USER_UPDATED',
        resourceCode: 'permission',
        actionCode: 'create',
      }),
      req
    );
    expect(syncPlatformSuperAdminPermissions).toHaveBeenCalled();
    expect(syncTenantAdminPermissions).toHaveBeenCalled();
  });

  test('createPermissionsBulk collects per-item errors', async () => {
    findProductByCode.mockResolvedValue({ id: 'prod-1', code: 'cybersio' });
    findByKey
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'perm-existing' });
    upsertResource.mockResolvedValue('res-1');
    ensureAction.mockResolvedValue('act-1');
    createPermission.mockResolvedValue({ id: 'perm-1', permission_key: 'cybersio.a.read' });

    const result = await createPermissionsBulkService(
      {
        permissions: [
          { productCode: 'cybersio', resourceCode: 'a', actionCode: 'read' },
          { productCode: 'cybersio', resourceCode: 'b', actionCode: 'read' },
        ],
      },
      req
    );

    expect(result.createdCount).toBe(1);
    expect(result.errorCount).toBe(1);
    expect(result.errors[0].index).toBe(1);
    expect(recordAudit).toHaveBeenCalled();
    expect(syncPlatformSuperAdminPermissions).toHaveBeenCalled();
    expect(syncTenantAdminPermissions).toHaveBeenCalled();
  });

  test('updatePermission records audit', async () => {
    findById.mockResolvedValue({ id: 'perm-1', permission_key: 'cybersio.user.read' });
    updatePermission.mockResolvedValue({ id: 'perm-1' });

    await updatePermissionService('perm-1', { description: 'Updated', isEnabled: false }, req);

    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'USER_UPDATED',
        resourceCode: 'permission',
        actionCode: 'update',
      }),
      req
    );
  });

  test('deletePermission records audit', async () => {
    findById.mockResolvedValue({ id: 'perm-1', permission_key: 'cybersio.user.read' });
    deletePermission.mockResolvedValue({ id: 'perm-1' });

    await deletePermissionService('perm-1', req);

    expect(deletePermission).toHaveBeenCalledWith('perm-1');
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'USER_UPDATED',
        resourceCode: 'permission',
        actionCode: 'delete',
      }),
      req
    );
  });

  test('getPermission hides platform-only catalog keys from every caller', async () => {
    findById.mockResolvedValue({
      id: 'perm-hidden',
      permission_key: 'cybersio.permission.create',
    });
    await expect(getPermissionService('perm-hidden')).rejects.toBeInstanceOf(NotFoundError);
  });
});
