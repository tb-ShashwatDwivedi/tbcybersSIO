import { jest } from '@jest/globals';

const query = jest.fn();

jest.unstable_mockModule('../database/pool.js', () => ({ query }));

const userRepo = await import('../repositories/user.repository.js');

describe('getEffectiveUserRoles', () => {
  beforeEach(() => query.mockReset());

  test('includes roles assigned through a profile', async () => {
    query.mockResolvedValue({ rows: [{ id: 'role-1', name: 'TENANT_ADMIN' }] });
    const rows = await userRepo.getEffectiveUserRoles('tenant-1', 'user-1');
    const sql = query.mock.calls[0][0];
    expect(sql).toContain('profile_roles');
    expect(sql).toContain('user_profiles');
    expect(sql).toContain('user_roles');
    expect(rows).toEqual([{ id: 'role-1', name: 'TENANT_ADMIN' }]);
  });
});
