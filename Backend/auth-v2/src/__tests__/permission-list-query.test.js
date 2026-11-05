import { parsePermissionIncludeDisabled } from '../lib/permission-list-query.js';

describe('parsePermissionIncludeDisabled', () => {
  test('all and empty show every row', () => {
    expect(parsePermissionIncludeDisabled(undefined)).toBe('all');
    expect(parsePermissionIncludeDisabled('')).toBe('all');
    expect(parsePermissionIncludeDisabled('all')).toBe('all');
  });

  test('inactive and disabled filter disabled permissions', () => {
    expect(parsePermissionIncludeDisabled('inactive')).toBe('disabled');
    expect(parsePermissionIncludeDisabled('disabled')).toBe('disabled');
    expect(parsePermissionIncludeDisabled('INACTIVE')).toBe('disabled');
  });

  test('active and enabled show enabled only', () => {
    expect(parsePermissionIncludeDisabled('active')).toBe(false);
    expect(parsePermissionIncludeDisabled('enabled')).toBe(false);
    expect(parsePermissionIncludeDisabled('unknown')).toBe(false);
  });
});
