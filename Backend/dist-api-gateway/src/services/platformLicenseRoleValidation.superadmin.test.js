jest.mock('axios');
jest.mock('../utils/logger', () => ({
  debug: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
}));

jest.mock('./ServiceDiscovery', () => ({
  getServiceUrl: jest.fn(),
  isServiceHealthy: jest.fn().mockResolvedValue(false),
}));

jest.mock('../utils/healthyServiceTarget', () => ({
  getHealthyServiceTarget: jest.fn().mockResolvedValue('https://rbac.test'),
}));

const axios = require('axios');
const { isSuperAdminFromRoles } = require('./platformLicenseRoleValidation');

describe('isSuperAdminFromRoles', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('recognizes legacy super_admin role name', async () => {
    await expect(isSuperAdminFromRoles(['super_admin'])).resolves.toBe(true);
    expect(axios.get).not.toHaveBeenCalled();
  });

  test('recognizes catalog super_admin permission on numeric role id', async () => {
    axios.get.mockResolvedValue({
      data: {
        data: {
          role: { role_name: 'custom_role' },
          permissions: [{ permission_name: 'super_admin' }],
        },
      },
    });

    await expect(isSuperAdminFromRoles(['125'])).resolves.toBe(true);
  });

  test('regular admin role id is not superadmin', async () => {
    axios.get.mockResolvedValue({
      data: {
        data: {
          role: { role_name: 'admin' },
          permissions: [{ permission_name: 'cyb.admin' }],
        },
      },
    });

    await expect(isSuperAdminFromRoles(['126'])).resolves.toBe(false);
  });
});
