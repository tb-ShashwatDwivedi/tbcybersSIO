import { jest } from '@jest/globals';

const findById = jest.fn();
const updateRole = jest.fn();
const updateRoleDescription = jest.fn();
const findPermissionIds = jest.fn();
const setRolePermissions = jest.fn();
const getRolePermissions = jest.fn();
const recordAudit = jest.fn();

jest.unstable_mockModule('../repositories/role.repository.js', () => ({
  findById,
  updateRole,
  updateRoleDescription,
  findPermissionIds,
  setRolePermissions,
  getRolePermissions,
  setRolePermissions,
  getRolePermissions,
}));
jest.unstable_mockModule('../services/audit.service.js', () => ({
  recordAudit,
}));

const { updateRole: updateRoleService } = await import('../services/role.service.js');
const { ValidationError } = await import('../lib/app-error.js');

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

  test('rejects system role rename', async () => {
    await expect(
      updateRoleService('tenant-b', 'role-1', { name: 'OTHER' }, req)
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
