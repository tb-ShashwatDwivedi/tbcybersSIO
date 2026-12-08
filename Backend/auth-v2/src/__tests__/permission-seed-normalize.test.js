import {
  normalizeSeedPermissionItem,
  shouldUpsertCatalogPermissionItem,
} from '../lib/seed-permission-normalize.js';

describe('normalizeSeedPermissionItem', () => {
  test('tbSOAR batch row (snake_case)', () => {
    expect(
      normalizeSeedPermissionItem({
        product_code: 'tbsoar',
        resource_code: 'dashboard',
        resource: 'dashboard',
        resource_name: 'dashboard',
        action_code: 'team_sla',
        description: 'tbsoar.dashboard.team_sla',
        is_enabled: true,
        product_name: 'tbSOAR',
      })
    ).toEqual({
      permissionKey: 'tbsoar.dashboard.team_sla',
      description: 'tbsoar.dashboard.team_sla',
      resourceName: 'dashboard',
      productName: 'tbSOAR',
      isEnabled: true,
    });
  });

  test('camelCase batch row keeps insert path for other tools', () => {
    expect(
      shouldUpsertCatalogPermissionItem({
        productCode: 'tbsiem',
        resourceCode: 'status',
        actionCode: 'read',
        description: 'Read cluster status',
      })
    ).toBe(false);
  });

  test('description-only canonical key', () => {
    expect(
      normalizeSeedPermissionItem({
        description: 'tbsoar.incidents.launch_playbook',
      })
    ).toEqual({
      permissionKey: 'tbsoar.incidents.launch_playbook',
      description: 'tbsoar.incidents.launch_playbook',
      resourceName: undefined,
      productName: undefined,
      isEnabled: undefined,
    });
  });
});