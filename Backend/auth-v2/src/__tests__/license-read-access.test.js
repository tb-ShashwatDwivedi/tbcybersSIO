import { jest } from '@jest/globals';

const permissionService = {
  userHasSuperAdminRole: jest.fn(),
  userHasTenantAdminRole: jest.fn(),
};

jest.unstable_mockModule('../services/permission.service.js', () => permissionService);

const { requireLicenseRead } = await import('../middleware/require-license-read.js');

function mockReqRes(userId = 'u1', tenantId = 't1') {
  const req = { user: { id: userId }, tenantId };
  const next = jest.fn();
  return { req, next };
}

describe('requireLicenseRead', () => {
  beforeEach(() => {
    permissionService.userHasSuperAdminRole.mockReset();
    permissionService.userHasTenantAdminRole.mockReset();
  });

  test('allows tenant admin', async () => {
    permissionService.userHasSuperAdminRole.mockResolvedValue(false);
    permissionService.userHasTenantAdminRole.mockResolvedValue(true);
    const { req, next } = mockReqRes();
    await requireLicenseRead(req, {}, next);
    expect(next).toHaveBeenCalledWith();
  });

  test('forbids other users', async () => {
    permissionService.userHasSuperAdminRole.mockResolvedValue(false);
    permissionService.userHasTenantAdminRole.mockResolvedValue(false);
    const { req, next } = mockReqRes();
    await requireLicenseRead(req, {}, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
  });
});