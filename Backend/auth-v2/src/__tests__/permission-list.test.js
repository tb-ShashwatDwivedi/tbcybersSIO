import { jest } from '@jest/globals';

const query = jest.fn();

jest.unstable_mockModule('../config/env.js', () => ({
  env: { pgSchema: 'cybersio' },
}));
jest.unstable_mockModule('../database/pool.js', () => ({ query }));

const { listPermissions } = await import('../services/permission.service.js');

describe('listPermissions', () => {
  beforeEach(() => {
    query.mockReset();
    query.mockResolvedValue({ rows: [] });
  });

  test('omits cybersio.tenant.* from the catalog', async () => {
    await listPermissions({});
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('p.permission_key NOT LIKE ALL');
    expect(params[0]).toEqual(['cybersio.tenant.%']);
  });
});
