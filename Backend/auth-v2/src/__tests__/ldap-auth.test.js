import { jest } from '@jest/globals';

const findBySlug = jest.fn();
const findByIdTenant = jest.fn();
const findByConfigKey = jest.fn();
const findByProviderSubject = jest.fn();
const upsertLdapIdentity = jest.fn();
const markExternalStatus = jest.fn();
const findByIdUser = jest.fn();
const findByEmail = jest.fn();
const findByUsername = jest.fn();
const createUser = jest.fn();
const updateUser = jest.fn();
const findByName = jest.fn();
const assignUserRole = jest.fn();
const revokeAllActiveSessionsForUser = jest.fn();
const authenticateDirect = jest.fn();
const issueAuthTokens = jest.fn();
const recordAudit = jest.fn();

jest.unstable_mockModule('../repositories/tenant.repository.js', () => ({
  findBySlug,
  findById: findByIdTenant,
}));
jest.unstable_mockModule('../repositories/auth-provider.repository.js', () => ({
  findByConfigKey,
  upsertLdapProviderFromConfig: jest.fn(),
  listLdapByTenant: jest.fn(),
  disableMissingLdapConfigKeys: jest.fn(),
  findById: jest.fn(),
}));
jest.unstable_mockModule('../repositories/external-identity.repository.js', () => ({
  findByProviderSubject,
  upsertLdapIdentity,
  markExternalStatus,
}));
jest.unstable_mockModule('../repositories/user.repository.js', () => ({
  findById: findByIdUser,
  findByEmail,
  findByUsername,
  createUser,
  updateUser,
  getUserRoles: jest.fn(),
  getUserGroups: jest.fn(),
  getUserProfiles: jest.fn(),
}));
jest.unstable_mockModule('../repositories/role.repository.js', () => ({
  findByName,
  assignUserRole,
}));
jest.unstable_mockModule('../repositories/session.repository.js', () => ({
  revokeAllActiveSessionsForUser,
  createSession: jest.fn(),
}));
jest.unstable_mockModule('../lib/ldap/authenticate-direct.js', () => ({
  authenticateDirect,
}));
jest.unstable_mockModule('../services/auth/session-issue.js', () => ({
  issueAuthTokens,
}));
jest.unstable_mockModule('../services/audit.service.js', () => ({
  recordAudit,
}));

const {
  setLdapProvidersForTests,
  resetLdapRegistryForTests,
} = await import('../config/ldap-registry.js');
const { ldapLogin } = await import('../services/auth/ldap-auth.service.js');
const { UnauthorizedError, ValidationError, ConflictError } = await import(
  '../lib/app-error.js'
);

const provider = {
  id: 'tb',
  name: 'TB',
  tenantId: 'tenant-1',
  tenantSlug: 'platform',
  loginDomains: ['tech-bridge.biz'],
  emailDomain: 'tech-bridge.biz',
  defaultRoleName: 'TENANT_USER',
  userFilter: '(&(objectClass=user)(sAMAccountName={{username}}))',
  authMode: 'direct',
  url: 'ldap://x',
  bindDN: 'cn=x',
  bindPassword: 'y',
  searchBase: 'dc=x',
};

describe('ldapLogin', () => {
  const req = { ip: '127.0.0.1', headers: {} };

  beforeEach(() => {
    jest.clearAllMocks();
    resetLdapRegistryForTests();
    setLdapProvidersForTests([{ ...provider, dbProviderId: 'db-p1' }]);
    findByIdTenant.mockResolvedValue({ id: 'tenant-1', status: 'active', slug: 'platform' });
    findByConfigKey.mockResolvedValue({
      id: 'db-p1',
      tenant_id: 'tenant-1',
      is_enabled: true,
      config_key: 'tb',
    });
    recordAudit.mockResolvedValue(undefined);
    issueAuthTokens.mockResolvedValue({ accessToken: 'a', refreshToken: 'r', expiresIn: 900 });
    upsertLdapIdentity.mockResolvedValue({ id: 'eid' });
  });

  test('requires loginDomain or providerId', async () => {
    await expect(
      ldapLogin({ username: 'jdoe', password: 'x' }, req)
    ).rejects.toBeInstanceOf(ValidationError);
  });

  test('provisions new user once', async () => {
    authenticateDirect.mockResolvedValue({
      dn: 'CN=jdoe,DC=x',
      externalSubject: 'guid-1',
      username: 'jdoe',
      email: 'jdoe@tech-bridge.biz',
      displayName: 'J Doe',
      disabled: false,
      groups: [],
      attributes: {},
    });
    findByProviderSubject.mockResolvedValue(null);
    findByEmail.mockResolvedValue(null);
    findByUsername.mockResolvedValue(null);
    createUser.mockResolvedValue({
      id: 'u1',
      tenant_id: 'tenant-1',
      username: 'jdoe',
      email: 'jdoe@tech-bridge.biz',
      status: 'active',
      identity_source: 'ldap',
    });
    findByName.mockResolvedValue({ id: 'role-1', name: 'TENANT_USER', status: 'active' });

    const result = await ldapLogin(
      { username: 'jdoe', password: 'secret', loginDomain: 'tech-bridge.biz' },
      req
    );

    expect(createUser).toHaveBeenCalledTimes(1);
    expect(upsertLdapIdentity).toHaveBeenCalledWith(
      expect.objectContaining({ externalSubject: 'guid-1', providerId: 'db-p1' })
    );
    expect(assignUserRole).toHaveBeenCalledWith('u1', 'role-1', null);
    expect(result.accessToken).toBe('a');
  });

  test('second login upserts same subject without new user', async () => {
    authenticateDirect.mockResolvedValue({
      dn: 'CN=jdoe,DC=x',
      externalSubject: 'guid-1',
      username: 'jdoe',
      email: 'jdoe@tech-bridge.biz',
      displayName: 'J Doe',
      disabled: false,
      groups: [],
      attributes: {},
    });
    findByProviderSubject.mockResolvedValue({
      id: 'eid',
      user_id: 'u1',
      provider_id: 'db-p1',
      external_subject: 'guid-1',
    });
    findByIdUser.mockResolvedValue({
      id: 'u1',
      tenant_id: 'tenant-1',
      username: 'jdoe',
      email: 'jdoe@tech-bridge.biz',
      status: 'active',
      identity_source: 'ldap',
    });
    updateUser.mockResolvedValue({
      id: 'u1',
      tenant_id: 'tenant-1',
      username: 'jdoe',
      status: 'active',
    });

    await ldapLogin(
      { username: 'jdoe@tech-bridge.biz', password: 'secret' },
      req
    );

    expect(createUser).not.toHaveBeenCalled();
    expect(updateUser).toHaveBeenCalled();
    expect(upsertLdapIdentity).toHaveBeenCalled();
  });

  test('AD disabled rejects and revokes sessions', async () => {
    authenticateDirect.mockResolvedValue({
      dn: 'CN=jdoe,DC=x',
      externalSubject: 'guid-1',
      username: 'jdoe',
      email: 'jdoe@tech-bridge.biz',
      displayName: 'J',
      disabled: true,
      groups: [],
      attributes: {},
    });
    findByProviderSubject.mockResolvedValue({
      id: 'eid',
      user_id: 'u1',
    });

    await expect(
      ldapLogin({ username: 'jdoe', password: 'x', loginDomain: 'tech-bridge.biz' }, req)
    ).rejects.toBeInstanceOf(UnauthorizedError);

    expect(markExternalStatus).toHaveBeenCalledWith('eid', 'disabled');
    expect(updateUser).toHaveBeenCalledWith('tenant-1', 'u1', { status: 'inactive' });
    expect(revokeAllActiveSessionsForUser).toHaveBeenCalledWith('u1', 'ldap_account_disabled');
    expect(issueAuthTokens).not.toHaveBeenCalled();
  });

  test('suspended local user cannot login', async () => {
    authenticateDirect.mockResolvedValue({
      dn: 'CN=jdoe,DC=x',
      externalSubject: 'guid-1',
      username: 'jdoe',
      email: 'jdoe@tech-bridge.biz',
      displayName: 'J',
      disabled: false,
      groups: [],
      attributes: {},
    });
    findByProviderSubject.mockResolvedValue({ user_id: 'u1', id: 'eid' });
    findByIdUser.mockResolvedValue({
      id: 'u1',
      tenant_id: 'tenant-1',
      status: 'suspended',
    });

    await expect(
      ldapLogin({ username: 'jdoe', password: 'x', loginDomain: 'tech-bridge.biz' }, req)
    ).rejects.toBeInstanceOf(UnauthorizedError);
    expect(issueAuthTokens).not.toHaveBeenCalled();
  });

  test('email collision across tenants rejected', async () => {
    authenticateDirect.mockResolvedValue({
      dn: 'CN=jdoe,DC=x',
      externalSubject: 'guid-new',
      username: 'jdoe',
      email: 'jdoe@tech-bridge.biz',
      displayName: 'J',
      disabled: false,
      groups: [],
      attributes: {},
    });
    findByProviderSubject.mockResolvedValue(null);
    findByEmail.mockResolvedValue({
      id: 'other',
      tenant_id: 'tenant-other',
      identity_source: 'ldap',
    });

    await expect(
      ldapLogin({ username: 'jdoe', password: 'x', loginDomain: 'tech-bridge.biz' }, req)
    ).rejects.toBeInstanceOf(ConflictError);
  });

  test('outage does not flip user status', async () => {
    const { AppError } = await import('../lib/app-error.js');
    authenticateDirect.mockRejectedValue(
      new AppError('Directory service unavailable', 503, 'LDAP_UNAVAILABLE')
    );

    await expect(
      ldapLogin({ username: 'jdoe', password: 'x', loginDomain: 'tech-bridge.biz' }, req)
    ).rejects.toMatchObject({ code: 'LDAP_UNAVAILABLE' });

    expect(updateUser).not.toHaveBeenCalled();
    expect(markExternalStatus).not.toHaveBeenCalled();
  });
});
