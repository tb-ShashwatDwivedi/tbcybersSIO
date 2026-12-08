import { parsePermissionKey } from '../lib/permission-key.js';

describe('parsePermissionKey', () => {
  test('splits product.resource.action', () => {
    expect(parsePermissionKey('tbsoar.dashboard.view')).toEqual({
      productCode: 'tbsoar',
      resourceCode: 'dashboard',
      actionCode: 'view',
      permissionKey: 'tbsoar.dashboard.view',
    });
  });

  test('joins multi-segment resources with underscore', () => {
    expect(parsePermissionKey('tbsoar.audit.log.read')).toEqual({
      productCode: 'tbsoar',
      resourceCode: 'audit_log',
      actionCode: 'read',
      permissionKey: 'tbsoar.audit.log.read',
    });
  });

  test('rejects too few segments', () => {
    expect(() => parsePermissionKey('tbsoar.dashboard')).toThrow(/product\.resource\.action/);
  });
});