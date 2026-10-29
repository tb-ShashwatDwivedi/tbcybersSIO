import { jest } from '@jest/globals';

const listProfiles = jest.fn();
const findById = jest.fn();
const createProfile = jest.fn();
const updateProfile = jest.fn();
const setProfileRoles = jest.fn();
const setProfileUsers = jest.fn();
const getProfileRoles = jest.fn();
const getProfileUsers = jest.fn();
const findProfilesByIds = jest.fn();
const setUserProfiles = jest.fn();
const findRolesByIds = jest.fn();
const listProducts = jest.fn();

jest.unstable_mockModule('../repositories/profile.repository.js', () => ({
  listProfiles,
  findById,
  createProfile,
  updateProfile,
  deleteProfile: jest.fn(),
  getProfileRoles,
  getProfileUsers,
  setProfileRoles,
  setProfileUsers,
  findProfilesByIds,
  setUserProfiles,
}));

jest.unstable_mockModule('../repositories/role.repository.js', () => ({
  findRolesByIds,
}));

jest.unstable_mockModule('../repositories/permission.repository.js', () => ({
  listProducts,
}));

jest.unstable_mockModule('../lib/product-catalog-admin.js', () => ({
  assertProductCatalogAdmin: jest.fn().mockResolvedValue(undefined),
}));

jest.unstable_mockModule('../database/pool.js', () => ({
  query: jest.fn(),
}));

const profileService = await import('../services/profile.service.js');

describe('profile.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    listProducts.mockResolvedValue([{ id: 'prod-1', code: 'tbsiem' }]);
  });

  test('createProfile validates roles and returns detail', async () => {
    createProfile.mockResolvedValue({ id: 'p1', name: 'SIEM Kit' });
    findRolesByIds.mockResolvedValue([{ id: 'r1' }]);
    getProfileRoles.mockResolvedValue([{ id: 'r1', name: 'Viewer' }]);
    getProfileUsers.mockResolvedValue([]);
    findById.mockResolvedValue({ id: 'p1', name: 'SIEM Kit' });

    const req = { user: { id: 'admin' } };
    const result = await profileService.createProfile(
      'tenant-1',
      { name: 'SIEM Kit', roleIds: ['r1'] },
      req
    );

    expect(setProfileRoles).toHaveBeenCalledWith('tenant-1', 'p1', ['r1'], 'admin');
    expect(result.roles).toHaveLength(1);
  });

  test('assignUserProfiles rejects unknown profile ids', async () => {
    findProfilesByIds.mockResolvedValue([]);

    await expect(
      profileService.assignUserProfiles('tenant-1', 'u1', ['bad'], 'admin')
    ).rejects.toThrow('One or more profileIds are invalid');
  });
});
