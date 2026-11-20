import { jest } from '@jest/globals';

const findById = jest.fn();
const getUserRoles = jest.fn();
const getUserGroups = jest.fn();
const getUserProfiles = jest.fn();
const userHasNamedRole = jest.fn();

jest.unstable_mockModule('../repositories/user.repository.js', () => ({
  findById,
  getUserRoles,
  getUserGroups,
  getUserProfiles,
  userHasNamedRole,
}));

jest.unstable_mockModule('../database/pool.js', () => ({
  withTransaction: jest.fn(),
  query: jest.fn(),
}));

const { getUser } = await import('../services/user.service.js');

describe('getUser', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    findById.mockResolvedValue({
      id: 'u1',
      tenant_id: 't1',
      username: 'alice',
      email: 'alice@example.com',
    });
    getUserRoles.mockResolvedValue([{ id: 'r1', name: 'Admin' }]);
    getUserGroups.mockResolvedValue([]);
    getUserProfiles.mockResolvedValue([
      { id: 'p1', name: 'SIEM User', product_id: 'prod-1', product_code: 'tbsiem' },
    ]);
    userHasNamedRole.mockResolvedValue(false);
  });

  test('includes profiles and profileIds', async () => {
    const user = await getUser('t1', 'u1');

    expect(getUserProfiles).toHaveBeenCalledWith('t1', 'u1');
    expect(user.profiles).toHaveLength(1);
    expect(user.profiles[0].name).toBe('SIEM User');
    expect(user.profileIds).toEqual(['p1']);
    expect(user.roleIds).toEqual(['r1']);
  });

  test('hides a user who holds SUPER_ADMIN', async () => {
    userHasNamedRole.mockResolvedValue(true);
    await expect(getUser('t1', 'u1')).rejects.toMatchObject({ statusCode: 404 });
  });
});
