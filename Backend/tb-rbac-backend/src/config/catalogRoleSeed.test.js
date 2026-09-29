/**
 * Verifies TB PAM catalog seed does not reset custom role products on restart.
 */
const database = require('./database');

describe('catalog role seed', () => {
  const customProducts = JSON.stringify([
    { label: 'tbpam', value: 'tbpam' },
    { label: 'tbsiem', value: 'tbsiem' },
    { label: 'tbueba', value: 'tbueba' },
  ]);

  beforeAll(async () => {
    await database.initialize();
  });

  afterAll(async () => {
    await database.close();
  });

  it('does not overwrite tbpamadmin product when initializeSchema runs again', async () => {
    await database.query(
      `UPDATE rbac_roles SET product = $1::jsonb, updated_at = CURRENT_TIMESTAMP WHERE role_name = 'tbpamadmin'`,
      [customProducts],
      { isWrite: true }
    );

    await database.initializeSchema();

    const row = await database.getRole('tbpamadmin');
    expect(row).toBeTruthy();
    expect(Array.isArray(row.product)).toBe(true);
    expect(row.product.map((p) => p.value).sort()).toEqual(['tbueba', 'tbpam', 'tbsiem']);
  });

  it('seeds canonical catalog permissions (cyb, tbiam, deployer, approver)', async () => {
    await database.initializeSchema();

    const rows = await database.listPermissions();
    const names = rows.map((row) => row.permission_name);

    expect(names).toEqual(
      expect.arrayContaining([
        'cyb.admin',
        'cyb.manager',
        'cyb.user',
        'tbiam.admin',
        'tbiam.manager',
        'tbiam.user',
        'deployer',
        'approver'
      ])
    );
  });
});
