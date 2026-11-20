import { jest } from '@jest/globals';

const findById = jest.fn();
const updateRole = jest.fn();
const updateRoleDescription = jest.fn();
const findPermissionIds = jest.fn();
const findPermissionKeysByIds = jest.fn();
const setRolePermissions = jest.fn();
const getRolePermissions = jest.fn();
const recordAudit = jest.fn();

jest.unstable_mockModule('../repositories/role.repository.js', () => ({
  findById,
  updateRole,
  updateRoleDescription,
  findPermissionIds,
  findPermissionKeysByIds,
  setRolePermissions,
  getRolePermissions,
  setRolePermissions,
  getRolePermissions,
}));
jest.unstable_mockModule('../services/audit.service.js', () => ({
  recordAudit,
}));
jest.unstable_mockModule('../database/pool.js', () => ({
  query: jest.fn(),
}));

const { updateRole: updateRoleService } = await import('../services/role.service.js');
const { ValidationError, NotFoundError } = await import('../lib/app-error.js');

describe('system role PATCH', () => {
  const req = { user: { id: 'actor-1' } };
  const systemRole = {
    id: 'role-1',
    tenant_id: 'tenant-b',
    name: 'TENANT_ADMIN',
    description: 'Tenant administrator',
    status: 'active',
    is_system: true,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    findById.mockResolvedValue(systemRole);
    updateRoleDescription.mockResolvedValue(systemRole);
    findPermissionIds.mockResolvedValue(['p1', 'p2']);
    findPermissionKeysByIds.mockResolvedValue(['cybersio.user.read']);
    getRolePermissions.mockResolvedValue([]);
    recordAudit.mockResolvedValue(undefined);
  });

  test('allows permissionIds on system role', async () => {
    await updateRoleService('tenant-b', 'role-1', { permissionIds: ['p1', 'p2'] }, req);
    expect(setRolePermissions).toHaveBeenCalledWith(
      'tenant-b',
      'role-1',
      ['p1', 'p2'],
      'actor-1'
    );
    expect(updateRole).not.toHaveBeenCalled();
  });

  test('rejects tenant permissions on a non-super-admin role', async () => {
    findPermissionKeysByIds.mockResolvedValue(['cybersio.tenant.read']);
    await expect(
      updateRoleService('tenant-b', 'role-1', { permissionIds: ['p1'] }, req)
    ).rejects.toBeInstanceOf(ValidationError);
    expect(setRolePermissions).not.toHaveBeenCalled();
  });

  test('hides SUPER_ADMIN from role update', async () => {
    findById.mockResolvedValue({ ...systemRole, name: 'SUPER_ADMIN' });
    await expect(
      updateRoleService('tenant-b', 'role-1', { description: 'nope' }, req)
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(setRolePermissions).not.toHaveBeenCalled();
    expect(updateRoleDescription).not.toHaveBeenCalled();
  });

  test('rejects system role rename', async () => {
    await expect(
      updateRoleService('tenant-b', 'role-1', { name: 'OTHER' }, req)
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
