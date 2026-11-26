import { jest } from '@jest/globals';

const createUser = jest.fn();
const findById = jest.fn();
const getUserRoles = jest.fn();
const getUserGroups = jest.fn();
const getUserProfiles = jest.fn();
const userHasNamedRole = jest.fn();
const createCredential = jest.fn();
const setUserRoles = jest.fn();
const findRolesByIds = jest.fn();
const assignUserProfiles = jest.fn();
const recordAudit = jest.fn();
const withTransaction = jest.fn();
const hashPassword = jest.fn();

jest.unstable_mockModule('../repositories/user.repository.js', () => ({
  createUser,
  findById,
  getUserRoles,
  getUserGroups,
  getUserProfiles,
  userHasNamedRole,
}));
jest.unstable_mockModule('../repositories/credential.repository.js', () => ({
  createCredential,
}));
jest.unstable_mockModule('../repositories/role.repository.js', () => ({
  findRolesByIds,
  setUserRoles,
}));
jest.unstable_mockModule('../services/profile.service.js', () => ({
  assignUserProfiles,
}));
jest.unstable_mockModule('../database/pool.js', () => ({
  withTransaction,
  query: jest.fn(),
}));
jest.unstable_mockModule('../services/audit.service.js', () => ({
  recordAudit,
}));
jest.unstable_mockModule('../lib/password.js', () => ({
  hashPassword,
}));
jest.unstable_mockModule('../services/password-enforcement.service.js', () => ({
  assertPasswordAllowed: jest.fn().mockResolvedValue(undefined),
  applyLocalUserPassword: jest.fn().mockResolvedValue(undefined),
}));
jest.unstable_mockModule('../services/license/license-enforcement.service.js', () => ({
  assertSeatAvailableForNewAssignment: jest.fn().mockResolvedValue(undefined),
  adjustSeatsAfterRoleChange: jest.fn().mockResolvedValue(undefined),
  getUserRoleIds: jest.fn().mockResolvedValue([]),
  releaseSeatOnUserDelete: jest.fn().mockResolvedValue(undefined),
}));

const { createUser: createUserService } = await import('../services/user.service.js');

describe('user create roleIds', () => {
  const req = { user: { id: 'actor-1' } };
  const base = {
    username: 'alice',
    email: 'alice@example.com',
    password: 'Password1!',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    withTransaction.mockImplementation(async (fn) => fn({}));
    createUser.mockResolvedValue({ id: 'u-new', username: 'alice' });
    hashPassword.mockResolvedValue('hash');
    createCredential.mockResolvedValue(undefined);
    recordAudit.mockResolvedValue(undefined);
    findRolesByIds.mockResolvedValue([{ id: 'r1' }]);
    findById.mockResolvedValue({ id: 'u-new', username: 'alice', email: 'alice@example.com' });
    getUserRoles.mockResolvedValue([]);
    getUserGroups.mockResolvedValue([]);
    getUserProfiles.mockResolvedValue([]);
    userHasNamedRole.mockResolvedValue(false);
  });

  test('create without roleIds does not assign roles', async () => {
    await createUserService('tenant-1', { ...base }, req);

    expect(setUserRoles).not.toHaveBeenCalled();
    expect(assignUserProfiles).not.toHaveBeenCalled();
  });

  test('create with empty roleIds does not assign roles', async () => {
    await createUserService('tenant-1', { ...base, roleIds: [] }, req);

    expect(setUserRoles).not.toHaveBeenCalled();
  });

  test('create with roleIds assigns roles', async () => {
    findRolesByIds.mockResolvedValue([{ id: 'r1' }, { id: 'r2' }]);

    await createUserService('tenant-1', { ...base, roleIds: ['r1', 'r2'] }, req);

    expect(setUserRoles).toHaveBeenCalledWith('tenant-1', 'u-new', ['r1', 'r2'], 'actor-1', {});
  });

  test('create with profileIds only assigns profiles', async () => {
    assignUserProfiles.mockResolvedValue(undefined);
    getUserProfiles.mockResolvedValue([{ id: 'p1', name: 'Kit' }]);

    const result = await createUserService('tenant-1', { ...base, profileIds: ['p1'] }, req);

    expect(setUserRoles).not.toHaveBeenCalled();
    expect(assignUserProfiles).toHaveBeenCalledWith('tenant-1', 'u-new', ['p1'], 'actor-1', {});
    expect(result.profiles).toHaveLength(1);
    expect(result.profileIds).toEqual(['p1']);
  });
});
