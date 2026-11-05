import { jest } from '@jest/globals';

const findById = jest.fn();
const resolveUserPermissions = jest.fn();

jest.unstable_mockModule('../repositories/tenant.repository.js', () => ({
  findById,
}));
jest.unstable_mockModule('../services/permission.service.js', () => ({
  resolveUserPermissions,
}));

const { resolveScopedTenantId, getScopedTenantId } = await import('../lib/tenant-scope.js');

describe('tenant-scope', () => {
  beforeEach(() => {
    findById.mockReset();
    resolveUserPermissions.mockReset();
  });

  test('uses session tenant when tenantId omitted', async () => {
    const req = { tenantId: 'session-1', user: { id: 'u1' }, query: {} };
    await expect(resolveScopedTenantId(req)).resolves.toBe('session-1');
    expect(resolveUserPermissions).not.toHaveBeenCalled();
  });

  test('allows cross-tenant when cybersio.tenant.read present', async () => {
    resolveUserPermissions.mockResolvedValue(new Set(['cybersio.tenant.read']));
    findById.mockResolvedValue({ id: 'tenant-b' });
    const req = {
      tenantId: 'session-1',
      user: { id: 'u1' },
      query: { tenantId: 'tenant-b' },
    };
    await expect(resolveScopedTenantId(req)).resolves.toBe('tenant-b');
  });

  test('denies cross-tenant without tenant.read', async () => {
    resolveUserPermissions.mockResolvedValue(new Set(['cybersio.user.create']));
    const req = {
      tenantId: 'session-1',
      user: { id: 'u1' },
      body: { tenantId: 'tenant-b' },
    };
    await expect(resolveScopedTenantId(req)).rejects.toMatchObject({
      message: 'Cross-tenant access denied',
    });
  });

  test('getScopedTenantId prefers scoped value', () => {
    expect(getScopedTenantId({ tenantId: 'a', scopedTenantId: 'b' })).toBe('b');
    expect(getScopedTenantId({ tenantId: 'a' })).toBe('a');
  });
});
