import { jest } from '@jest/globals';

const findByEmail = jest.fn();
const findById = jest.fn();
const findByUserId = jest.fn();
const verifyPassword = jest.fn();
const recordFailedLogin = jest.fn();
const resetFailedLogins = jest.fn();
const createSession = jest.fn();
const createRefreshToken = jest.fn();
const recordAudit = jest.fn();
const withTransaction = jest.fn();

jest.unstable_mockModule('../repositories/user.repository.js', () => ({
  findByEmail,
  findById: jest.fn(),
  getUserRoles: jest.fn(),
  getEffectiveUserRoles: jest.fn(),
  getUserGroups: jest.fn(),
  getUserProfiles: jest.fn(),
}));
const findBySlug = jest.fn();

jest.unstable_mockModule('../repositories/tenant.repository.js', () => ({
  findById,
  findBySlug,
}));
jest.unstable_mockModule('../repositories/credential.repository.js', () => ({
  findByUserId,
  recordFailedLogin,
  resetFailedLogins,
}));
const enforceMaxConcurrentSessions = jest.fn().mockResolvedValue(undefined);

jest.unstable_mockModule('../repositories/session.repository.js', () => ({
  createSession,
  enforceMaxConcurrentSessions,
}));
jest.unstable_mockModule('../repositories/refresh-token.repository.js', () => ({
  createRefreshToken,
}));
jest.unstable_mockModule('../lib/password.js', () => ({
  verifyPassword,
}));
jest.unstable_mockModule('../database/pool.js', () => ({
  withTransaction,
}));
jest.unstable_mockModule('../services/audit.service.js', () => ({
  recordAudit,
}));
jest.unstable_mockModule('../config/env.js', () => ({
  env: { pgSchema: 'cybersio', jwtAccessTtlSeconds: 900, jwtRefreshTtlSeconds: 86400 },
}));
jest.unstable_mockModule('../lib/tokens.js', () => ({
  signAccessToken: () => 'access.jwt.token',
  hashToken: () => 'hash',
  generateOpaqueToken: () => 'refresh-opaque',
}));
jest.unstable_mockModule('../services/permission.service.js', () => ({
  getEffectivePermissionsForUser: jest.fn(),
}));
jest.unstable_mockModule('../services/license/license-enforcement.service.js', () => ({
  assertTenantPlatformLicenseForLogin: jest.fn().mockResolvedValue(null),
}));
jest.unstable_mockModule('../services/integrations/tbpam/tbpam.facade.js', () => ({
  enrichLoginSession: jest.fn().mockResolvedValue({ tbpamToken: null, tbpamresponse: null }),
}));
const userHasSuperAdminRole = jest.fn();
jest.unstable_mockModule('../services/permission.service.js', () => ({
  getEffectivePermissionsForUser: jest.fn(),
  userHasSuperAdminRole,
}));

const { login } = await import('../services/auth/auth.service.js');
const { ValidationError, UnauthorizedError, PasswordExpiredError } = await import('../lib/app-error.js');

describe('auth login', () => {
  const req = { ip: '127.0.0.1', headers: {} };

  beforeEach(async () => {
    jest.clearAllMocks();
    findBySlug.mockResolvedValue({ id: 'platform-tenant' });
    const { resetPlatformTenantIdCache } = await import('../lib/auth-failure-audit.js');
    resetPlatformTenantIdCache();
    userHasSuperAdminRole.mockResolvedValue(false);
    withTransaction.mockImplementation(async (fn) => {
      const client = { query: jest.fn() };
      return fn(client);
    });
    createSession.mockResolvedValue({ id: 'session-1' });
    recordAudit.mockResolvedValue(undefined);
  });

  test('rejects tenantSlug', async () => {
    await expect(
      login({ email: 'a@b.co', password: 'x', tenantSlug: 'acme' }, req)
    ).rejects.toBeInstanceOf(ValidationError);
  });

  test('rejects username', async () => {
    await expect(
      login({ email: 'a@b.co', password: 'x', username: 'admin' }, req)
    ).rejects.toBeInstanceOf(ValidationError);
  });

  test('resolves tenant from email on success path start', async () => {
    findByEmail.mockResolvedValue({
      id: 'u1',
      tenant_id: 't1',
      username: 'admin',
      status: 'active',
      identity_source: 'local',
    });
    findById.mockResolvedValue({ id: 't1', status: 'active', settings: {} });
    findByUserId.mockResolvedValue({
      password_hash: 'hash',
      locked_until: null,
      password_changed_at: new Date().toISOString(),
    });
    verifyPassword.mockResolvedValue(true);

    const result = await login({ email: 'Admin@Acme.Co', password: 'secret' }, req);

    expect(findByEmail).toHaveBeenCalledWith('admin@acme.co');
    expect(findById).toHaveBeenCalledWith('t1');
    expect(result.accessToken).toBe('access.jwt.token');
  });

  test('unknown email returns generic unauthorized', async () => {
    findByEmail.mockResolvedValue(null);
    await expect(login({ email: 'nope@x.co', password: 'secret' }, req)).rejects.toBeInstanceOf(
      UnauthorizedError
    );
    expect(findBySlug).toHaveBeenCalledWith('platform');
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'platform-tenant',
        eventType: 'AUTHENTICATION_FAILURE',
        reason: 'User not found or inactive',
        resourceCode: 'auth',
        actionCode: 'login',
        contextSnapshot: { actorEmail: 'nope@x.co' },
      }),
      req
    );
  });

  test('rejects expired password for local users when rotation is enabled', async () => {
    findByEmail.mockResolvedValue({
      id: 'u1',
      tenant_id: 't1',
      username: 'user',
      status: 'active',
      identity_source: 'local',
    });
    findById.mockResolvedValue({
      id: 't1',
      status: 'active',
      settings: { password: { rotation: { enabled: true, max_age_days: 90 } } },
    });
    findByUserId.mockResolvedValue({
      password_hash: 'hash',
      locked_until: null,
      password_changed_at: new Date('2020-01-01').toISOString(),
    });
    verifyPassword.mockResolvedValue(true);

    await expect(login({ email: 'user@x.co', password: 'secret' }, req)).rejects.toBeInstanceOf(
      PasswordExpiredError
    );
  });

  test('allows expired password for SUPER_ADMIN when rotation is enabled', async () => {
    userHasSuperAdminRole.mockResolvedValue(true);
    findByEmail.mockResolvedValue({
      id: 'u1',
      tenant_id: 't1',
      username: 'admin',
      status: 'active',
      identity_source: 'local',
    });
    findById.mockResolvedValue({
      id: 't1',
      status: 'active',
      settings: { password: { rotation: { enabled: true, max_age_days: 90 } } },
    });
    findByUserId.mockResolvedValue({
      password_hash: 'hash',
      locked_until: null,
      password_changed_at: new Date('2020-01-01').toISOString(),
    });
    verifyPassword.mockResolvedValue(true);

    const result = await login({ email: 'admin@platform.co', password: 'secret' }, req);

    expect(result.accessToken).toBe('access.jwt.token');
    expect(userHasSuperAdminRole).toHaveBeenCalledWith('u1', 't1');
  });
});
