import { jest } from '@jest/globals';

const findBySlug = jest.fn();
const recordAudit = jest.fn();

jest.unstable_mockModule('../repositories/tenant.repository.js', () => ({
  findBySlug,
}));
jest.unstable_mockModule('../services/audit.service.js', () => ({
  recordAudit,
}));

const {
  getPlatformTenantId,
  recordAuthFailureAudit,
  resetPlatformTenantIdCache,
} = await import('../lib/auth-failure-audit.js');

describe('recordAuthFailureAudit', () => {
  const req = { ip: '10.0.0.1', headers: { 'user-agent': 'jest' } };

  beforeEach(() => {
    jest.clearAllMocks();
    resetPlatformTenantIdCache();
    recordAudit.mockResolvedValue(undefined);
    findBySlug.mockResolvedValue({ id: 'platform-tenant' });
  });

  test('uses platform tenant when user is missing', async () => {
    await recordAuthFailureAudit(req, {
      actionCode: 'login',
      reason: 'User not found or inactive',
      normalizedEmail: 'ghost@x.co',
    });
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'platform-tenant',
        contextSnapshot: { actorEmail: 'ghost@x.co' },
      }),
      req
    );
  });

  test('uses user tenant when present', async () => {
    await recordAuthFailureAudit(req, {
      actionCode: 'login',
      reason: 'User not found or inactive',
      normalizedEmail: 'off@x.co',
      user: { id: 'u1', tenant_id: 't-customer' },
    });
    expect(findBySlug).not.toHaveBeenCalled();
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 't-customer', actorUserId: 'u1' }),
      req
    );
  });

  test('caches platform tenant id', async () => {
    await getPlatformTenantId();
    await getPlatformTenantId();
    expect(findBySlug).toHaveBeenCalledTimes(1);
  });
});