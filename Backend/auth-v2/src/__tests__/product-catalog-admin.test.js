import { jest } from '@jest/globals';

const userHasSuperAdminRole = jest.fn();
const resolveUserPermissions = jest.fn();

jest.unstable_mockModule('../services/permission.service.js', () => ({
  userHasSuperAdminRole,
  resolveUserPermissions,
}));

const { assertProductCatalogAdmin, userCanAdminProductCatalog } = await import(
  '../lib/product-catalog-admin.js'
);
const { ForbiddenError } = await import('../lib/app-error.js');

describe('product-catalog-admin', () => {
  const req = { user: { id: 'u1' }, tenantId: 't1' };

  beforeEach(() => {
    jest.clearAllMocks();
    userHasSuperAdminRole.mockResolvedValue(false);
  });

  test('userCanAdminProductCatalog allows cybersio IAM permission', async () => {
    resolveUserPermissions.mockResolvedValue(new Set(['cybersio.permission.create']));
    await expect(
      userCanAdminProductCatalog(req, 'cybersio', 'permission', 'create')
    ).resolves.toBe(true);
  });

  test('userCanAdminProductCatalog allows product-scoped permission', async () => {
    resolveUserPermissions.mockResolvedValue(new Set(['tbsiem.permission.create']));
    await expect(
      userCanAdminProductCatalog(req, 'tbsiem', 'permission', 'create')
    ).resolves.toBe(true);
  });

  test('assertProductCatalogAdmin rejects cross-product create', async () => {
    resolveUserPermissions.mockResolvedValue(new Set(['cybersio.permission.create']));
    await expect(
      assertProductCatalogAdmin(req, 'tbsiem', 'permission', 'create')
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  test('tbpam.administer.administer bypasses IAM catalog admin for permission create', async () => {
    resolveUserPermissions.mockResolvedValue(new Set(['tbpam.administer.administer']));
    await expect(
      userCanAdminProductCatalog(req, 'tbsiem', 'permission', 'create')
    ).resolves.toBe(true);
  });
});
