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

  it('does not re-append tbiam to platform roles when initializeSchema runs again', async () => {
    const cybersioOnly = JSON.stringify([{ label: 'cybersio', value: 'cybersio' }]);
    await database.query(
      `UPDATE rbac_roles SET product = $1::jsonb, updated_at = CURRENT_TIMESTAMP WHERE role_name = 'admin'`,
      [cybersioOnly],
      { isWrite: true }
    );

    await database.initializeSchema();

    const row = await database.getRole('admin');
    expect(row).toBeTruthy();
    const values = (row.product || []).map((p) => String(p.value).toLowerCase());
    expect(values).not.toContain('tbiam');
    expect(values).toContain('cybersio');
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
