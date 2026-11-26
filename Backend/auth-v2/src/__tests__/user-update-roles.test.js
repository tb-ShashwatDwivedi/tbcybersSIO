import { jest } from '@jest/globals';

const updateUser = jest.fn();
const setUserRoles = jest.fn();
const findRolesByIds = jest.fn();
const findById = jest.fn();
const getUserRoles = jest.fn();
const getUserGroups = jest.fn();
const getUserProfiles = jest.fn();
const updatePassword = jest.fn();
const recordAudit = jest.fn();
const withTransaction = jest.fn();

jest.unstable_mockModule('../repositories/user.repository.js', () => ({
  updateUser,
  findById,
  getUserRoles,
  getUserGroups,
  getUserProfiles,
  userHasNamedRole: jest.fn().mockResolvedValue(false),
}));
jest.unstable_mockModule('../repositories/role.repository.js', () => ({
  findRolesByIds,
  setUserRoles,
}));
jest.unstable_mockModule('../repositories/credential.repository.js', () => ({
  updatePassword,
}));
const poolQuery = jest.fn().mockResolvedValue({ rows: [] });

jest.unstable_mockModule('../database/pool.js', () => ({
  withTransaction,
  query: poolQuery,
}));
jest.unstable_mockModule('../services/audit.service.js', () => ({
  recordAudit,
}));
jest.unstable_mockModule('../lib/password.js', () => ({
  hashPassword: jest.fn(),
  verifyPassword: jest.fn(),
}));
jest.unstable_mockModule('../services/license/license-enforcement.service.js', () => ({
  getUserRoleIds: jest.fn().mockResolvedValue(['r1']),
  adjustSeatsAfterRoleChange: jest.fn().mockResolvedValue(undefined),
  assertSeatAvailableForNewAssignment: jest.fn().mockResolvedValue(undefined),
  releaseSeatOnUserDelete: jest.fn().mockResolvedValue(undefined),
}));
const { updateUser: updateUserService } = await import('../services/user.service.js');

describe('user update roleIds', () => {
  const req = { user: { id: 'actor-1' } };

  beforeEach(() => {
    jest.clearAllMocks();
    poolQuery.mockResolvedValue({ rows: [] });
    withTransaction.mockImplementation(async (fn) =>
      fn({ query: jest.fn().mockResolvedValue({ rows: [] }) })
    );
    updateUser.mockResolvedValue({ id: 'u1', username: 'a' });
    findById.mockResolvedValue({ id: 'u1', username: 'a' });
    getUserRoles.mockResolvedValue([{ id: 'r1', name: 'A' }, { id: 'r2', name: 'B' }]);
    getUserGroups.mockResolvedValue([]);
    getUserProfiles.mockResolvedValue([]);
    findRolesByIds.mockResolvedValue([{ id: 'r1' }, { id: 'r2' }]);
    recordAudit.mockResolvedValue(undefined);
  });

  test('PATCH with roleIds calls setUserRoles and returns roles', async () => {
    const result = await updateUserService(
      'tenant-1',
      'u1',
      { roleIds: ['r1', 'r2'] },
      req
    );

    expect(setUserRoles).toHaveBeenCalledWith(
      'tenant-1',
      'u1',
      ['r1', 'r2'],
      'actor-1',
      expect.objectContaining({ query: expect.any(Function) })
    );
    expect(result.roles).toHaveLength(2);
  });
});
