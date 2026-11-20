import { jest } from '@jest/globals';

const findRolesByIds = jest.fn();
const userHasNamedRole = jest.fn();
const userHasSuperAdminRole = jest.fn();
const query = jest.fn();

jest.unstable_mockModule('../repositories/role.repository.js', () => ({
  findRolesByIds,
}));
jest.unstable_mockModule('../repositories/user.repository.js', () => ({
  userHasNamedRole,
}));
jest.unstable_mockModule('../services/permission.service.js', () => ({
  userHasSuperAdminRole,
}));
jest.unstable_mockModule('../database/pool.js', () => ({
  query,
}));

const {
  assertRoleIdsExcludeSuperAdmin,
  assertRoleNameNotReserved,
  assertSuperAdminUserVisibleToActor,
  assertSuperAdminRetention,
} = await import('../lib/platform-super-admin.js');
const { ValidationError, NotFoundError } = await import('../lib/app-error.js');

describe('platform SUPER_ADMIN guards', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('rejects reserved role name on create', () => {
    expect(() => assertRoleNameNotReserved('SUPER_ADMIN')).toThrow(ValidationError);
  });

  test('rejects assigning SUPER_ADMIN role id', async () => {
    findRolesByIds.mockResolvedValue([{ id: 'r1', name: 'SUPER_ADMIN', product_id: 'p1' }]);
    await expect(assertRoleIdsExcludeSuperAdmin('t1', ['r1'])).rejects.toBeInstanceOf(ValidationError);
  });

  test('hides super-admin user from tenant admin', async () => {
    userHasNamedRole.mockResolvedValue(true);
    userHasSuperAdminRole.mockResolvedValue(false);
    const req = { user: { id: 'u2' }, tenantId: 't1' };
    await expect(assertSuperAdminUserVisibleToActor(req, 't1', 'u1')).rejects.toBeInstanceOf(
      NotFoundError
    );
  });

  test('rejects removing last active SUPER_ADMIN via roleIds', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] })
      .mockResolvedValueOnce({ rows: [{ id: 'role-super' }] })
      .mockResolvedValueOnce({ rows: [{ cnt: 1 }] });
    userHasNamedRole.mockResolvedValue(true);
    findRolesByIds.mockResolvedValue([{ id: 'r2', name: 'TENANT_ADMIN' }]);

    await expect(
      assertSuperAdminRetention('t-platform', 'u1', { nextRoleIds: ['r2'] })
    ).rejects.toBeInstanceOf(ValidationError);
  });

  test('allows removing SUPER_ADMIN when another holder exists', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] })
      .mockResolvedValueOnce({ rows: [{ id: 'role-super' }] })
      .mockResolvedValueOnce({ rows: [{ cnt: 2 }] });
    userHasNamedRole.mockResolvedValue(true);
    findRolesByIds.mockResolvedValue([{ id: 'r2', name: 'TENANT_ADMIN' }]);

    await expect(
      assertSuperAdminRetention('t-platform', 'u1', { nextRoleIds: ['r2'] })
    ).resolves.toBeUndefined();
  });
});
