import { jest } from '@jest/globals';

const findEnabledByRealm = jest.fn();
const findByProviderSubject = jest.fn();
const upsertOidcIdentity = jest.fn();
const findProductIdByCode = jest.fn();
const listEnabledPermissionIds = jest.fn();
const attachPermissions = jest.fn();
const findByIdTenant = jest.fn();
const findByIdUser = jest.fn();
const findByEmail = jest.fn();
const findByUsername = jest.fn();
const createUser = jest.fn();
const updateUser = jest.fn();
const findByName = jest.fn();
const createRole = jest.fn();
const assignUserRole = jest.fn();
const issueAuthTokens = jest.fn();

jest.unstable_mockModule('../repositories/oidc-external-identity.repository.js', () => ({
  findEnabledByRealm,
  findByProviderSubject,
  upsertOidcIdentity,
  findProductIdByCode,
  listEnabledPermissionIds,
  attachPermissions,
}));
jest.unstable_mockModule('../repositories/tenant.repository.js', () => ({
  findById: findByIdTenant,
}));
jest.unstable_mockModule('../repositories/user.repository.js', () => ({
  findById: findByIdUser,
  findByEmail,
  findByUsername,
  createUser,
  updateUser,
}));
jest.unstable_mockModule('../repositories/role.repository.js', () => ({
  findByName,
  createRole,
  assignUserRole,
}));
jest.unstable_mockModule('../services/auth/session-issue.js', () => ({
  issueAuthTokens,
}));

const { tbiamSsoLogin } = await import('../services/auth/tbiam-sso.service.js');

const body = {
  username: 'Ada',
  email: 'ada@example.com',
  externalSubject: 'kc-sub',
  realm: 'guacamole',
  displayName: 'Ada Lovelace',
  roles: ['tb-admin'],
};

beforeEach(() => {
  jest.clearAllMocks();
  findEnabledByRealm.mockResolvedValue([{ id: 'prov-1', tenant_id: 'tenant-1' }]);
  findByIdTenant.mockResolvedValue({ id: 'tenant-1', status: 'active', settings: {} });
  findByProviderSubject.mockResolvedValue(null);
  findByEmail.mockResolvedValue(null);
  findByUsername.mockResolvedValue(null);
  createUser.mockResolvedValue({
    id: 'user-1',
    tenant_id: 'tenant-1',
    username: 'ada',
    email: 'ada@example.com',
    status: 'active',
    identity_source: 'oidc',
  });
  findProductIdByCode.mockResolvedValue('prod-tbiam');
  listEnabledPermissionIds.mockResolvedValue(['perm-1']);
  findByName.mockResolvedValue(null);
  createRole.mockResolvedValue({ id: 'role-1', name: 'tb-admin' });
  issueAuthTokens.mockResolvedValue({ accessToken: 'access', refreshToken: 'refresh', expiresIn: 900 });
});

test('known realm issues a session', async () => {
  const tokens = await tbiamSsoLogin(body, { headers: {} });
  expect(tokens).toEqual({ accessToken: 'access', refreshToken: 'refresh', expiresIn: 900 });
  expect(createUser).toHaveBeenCalledWith('tenant-1', expect.objectContaining({
    username: 'ada',
    identitySource: 'oidc',
  }));
  expect(assignUserRole).toHaveBeenCalledWith('user-1', 'role-1', null);
  expect(issueAuthTokens).toHaveBeenCalledWith(expect.objectContaining({ authProviderType: 'oidc' }));
});

test('same-tenant ldap email reuses that user', async () => {
  findByEmail.mockResolvedValue({
    id: 'ldap-user',
    tenant_id: 'tenant-1',
    username: 'ada',
    email: 'ada@example.com',
    identity_source: 'ldap',
    status: 'active',
  });
  const tokens = await tbiamSsoLogin(body, { headers: {} });
  expect(tokens.accessToken).toBe('access');
  expect(createUser).not.toHaveBeenCalled();
  expect(issueAuthTokens).toHaveBeenCalledWith(expect.objectContaining({
    user: expect.objectContaining({ id: 'ldap-user', identity_source: 'ldap' }),
  }));
});
