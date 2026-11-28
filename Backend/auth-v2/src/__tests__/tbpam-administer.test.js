import {
  collapseAdministerPermissionIds,
  expandTbpamAdminister,
  guacamoleSystemGrants,
  guacamoleSystemPatch,
  TBPAM_ADMINISTER_KEY,
} from '../lib/tbpam-administer.js';

const catalog = [
  'tbpam.users.read',
  'tbpam.users.create',
  'tbpam.assets.read',
  TBPAM_ADMINISTER_KEY,
  'tbpam.tbpamcore.create_user',
  'tbpam.tbpamcore.audit',
];

describe('tbpam administer', () => {
  test('administer expands to every enabled tbpam key and not other products', () => {
    const expanded = expandTbpamAdminister(
      [TBPAM_ADMINISTER_KEY, 'cybersio.user.read'],
      [...catalog, 'cybersio.role.read', 'tbsiem.role.read']
    );
    expect(expanded).toEqual(expect.arrayContaining(catalog));
    expect(expanded).toContain('cybersio.user.read');
    expect(expanded).not.toContain('cybersio.role.read');
    expect(expanded).not.toContain('tbsiem.role.read');
  });

  test('without administer, catalog keys are not added', () => {
    expect(expandTbpamAdminister(['tbpam.tbpamcore.create_user'], catalog)).toEqual([
      'tbpam.tbpamcore.create_user',
    ]);
  });

  test('role save keeps only administer among tbpam permissions', () => {
    const ids = collapseAdministerPermissionIds(
      ['adm', 'create', 'audit', 'other', 'unknown'],
      [
        { id: 'adm', permission_key: TBPAM_ADMINISTER_KEY },
        { id: 'create', permission_key: 'tbpam.tbpamcore.create_user' },
        { id: 'audit', permission_key: 'tbpam.tbpamcore.audit' },
        { id: 'other', permission_key: 'cybersio.user.read' },
      ]
    );
    expect(ids).toEqual(['adm', 'other', 'unknown']);
  });

  test('role save without administer keeps the smaller grants', () => {
    const ids = collapseAdministerPermissionIds(
      ['create', 'audit'],
      [
        { id: 'create', permission_key: 'tbpam.tbpamcore.create_user' },
        { id: 'audit', permission_key: 'tbpam.tbpamcore.audit' },
      ]
    );
    expect(ids).toEqual(['create', 'audit']);
  });

  test('effective administer maps to Guacamole ADMINISTER only', () => {
    expect(guacamoleSystemGrants([
      TBPAM_ADMINISTER_KEY,
      'tbpam.users.read',
      'tbpam.assets.create',
    ])).toEqual(['ADMINISTER']);
  });

  test('assets.create maps to connection grants and other core keys do not', () => {
    expect(guacamoleSystemGrants(['tbpam.assets.create', 'tbpam.users.read'])).toEqual([
      'CREATE_CONNECTION',
      'CREATE_CONNECTION_GROUP',
    ]);
    expect(guacamoleSystemGrants(['tbpam.tbpamcore.create_user', 'tbpam.tbpamcore.audit'])).toEqual([]);
  });

  test('removing assets.create removes leftover connection grants', () => {
    expect(guacamoleSystemPatch(['CREATE_CONNECTION', 'CREATE_CONNECTION_GROUP'], [])).toEqual([
      { op: 'remove', path: '/systemPermissions', value: 'CREATE_CONNECTION' },
      { op: 'remove', path: '/systemPermissions', value: 'CREATE_CONNECTION_GROUP' },
    ]);
  });

  test('new administer user is marked ADMINISTER and not CREATE_CONNECTION', () => {
    expect(guacamoleSystemPatch([], ['ADMINISTER'])).toEqual([
      { op: 'add', path: '/systemPermissions', value: 'ADMINISTER' },
    ]);
  });

  test('patch does not touch permissions outside administer and create connection', () => {
    const ops = guacamoleSystemPatch(['READ', 'CREATE_USER', 'CREATE_CONNECTION'], []);
    expect(ops).toEqual([
      { op: 'remove', path: '/systemPermissions', value: 'CREATE_CONNECTION' },
    ]);
    expect(ops.some((op) => op.value === 'READ' || op.value === 'CREATE_USER')).toBe(false);
  });
});
