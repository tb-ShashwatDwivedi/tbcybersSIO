import { jest } from '@jest/globals';

const resolveUserPermissions = jest.fn();
const userHasSuperAdminRole = jest.fn();

jest.unstable_mockModule('../services/permission.service.js', () => ({
  resolveUserPermissions,
  userHasSuperAdminRole,
}));

const recordAudit = jest.fn();
jest.unstable_mockModule('../services/audit.service.js', () => ({
  recordAudit,
}));

const { authorize } = await import('../services/authorization.service.js');

describe('authorization.service super admin', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resolveUserPermissions.mockResolvedValue(new Set(['cybersio.user.read']));
    recordAudit.mockResolvedValue(undefined);
  });

  test('SUPER_ADMIN allows any product permission key', async () => {
    userHasSuperAdminRole.mockResolvedValue(true);
    const req = { user: { id: 'u1' }, tenantId: 't1' };

    const result = await authorize(req, {
      product: 'tbsiem',
      resource: 'ng_siem_dashboard',
      action: 'read',
    });

    expect(result.allowed).toBe(true);
    expect(result.decision).toBe('ALLOW');
  });

  test('non–super-admin denied when key missing', async () => {
    userHasSuperAdminRole.mockResolvedValue(false);
    const req = { user: { id: 'u1' }, tenantId: 't1' };

    const result = await authorize(req, {
      product: 'tbsiem',
      resource: 'ng_siem_dashboard',
      action: 'read',
    });

    expect(result.allowed).toBe(false);
    expect(result.decision).toBe('DENY');
  });
});
