import { jest } from '@jest/globals';

const query = jest.fn();

jest.unstable_mockModule('../database/pool.js', () => ({ query }));

const { userHasTenantAdminRole } = await import('../services/permission.service.js');

describe('userHasTenantAdminRole', () => {
  beforeEach(() => query.mockReset());

  test('includes TENANT_ADMIN granted through a profile', async () => {
    query.mockResolvedValue({ rows: [{ '?column?': 1 }] });
    const ok = await userHasTenantAdminRole('user-1', 'tenant-1');
    const sql = query.mock.calls[0][0];
    expect(sql).toContain('profile_roles');
    expect(sql).toContain('user_profiles');
    expect(query.mock.calls[0][1]).toEqual(['user-1', 'tenant-1', 'TENANT_ADMIN']);
    expect(ok).toBe(true);
  });
});