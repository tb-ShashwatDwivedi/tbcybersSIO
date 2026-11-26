import { jest } from '@jest/globals';
import { statements as removeDroppedPermissions } from '../database/migrations/20261120124000_remove_dropped_catalog_permissions.js';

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

  test('omits platform-only keys from the catalog', async () => {
    await listPermissions({});
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('p.permission_key NOT LIKE ALL');
    expect(params[0]).toEqual([
      'cybersio.tenant.%',
      'cybersio.permission.create',
      'cybersio.permission.delete',
    ]);
  });
});

describe('dropped catalog permission migration', () => {
  test('schema rewrite does not change permission keys', () => {
    const sql = removeDroppedPermissions[2].replaceAll('cybersio.', 'public.');
    expect(sql).toContain('public."permissions"');
    expect(sql).toContain("'cybersio' || '.report.create'");
    expect(sql).toContain("'cybersio' || '.notification.send'");
    expect(sql).not.toContain('public.report.create');
  });
});
