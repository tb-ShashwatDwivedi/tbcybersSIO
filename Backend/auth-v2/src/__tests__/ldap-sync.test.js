import { jest } from '@jest/globals';

jest.unstable_mockModule('../repositories/user.repository.js', () => ({
  findById: jest.fn(),
  findByIdAny: jest.fn(),
  findByEmail: jest.fn(),
  findByUsername: jest.fn(),
  createUser: jest.fn(),
  updateUser: jest.fn(),
  reviveAndUpdateUser: jest.fn(),
  softDeleteUser: jest.fn(),
}));

jest.unstable_mockModule('../repositories/external-identity.repository.js', () => ({
  findByProviderSubjectAny: jest.fn(),
  upsertLdapIdentity: jest.fn(),
  softDeleteIdentitiesNotInSubjects: jest.fn(),
  softDeleteAllIdentitiesForProvider: jest.fn(),
  countOtherActiveLdapIdentities: jest.fn(),
}));

jest.unstable_mockModule('../repositories/role.repository.js', () => ({
  findByName: jest.fn(),
  assignUserRole: jest.fn(),
}));

jest.unstable_mockModule('../repositories/session.repository.js', () => ({
  revokeAllActiveSessionsForUser: jest.fn(),
}));

jest.unstable_mockModule('../repositories/auth-provider.repository.js', () => ({
  findLdapByIdForTenant: jest.fn(),
  listAllEnabledLdap: jest.fn(),
}));

jest.unstable_mockModule('../lib/ldap/directory-search.js', () => ({
  searchDirectoryUsers: jest.fn(),
  DEFAULT_SYNC_FILTER: '(objectClass=user)',
}));

jest.unstable_mockModule('../config/ldap-registry.js', () => ({
  rowToRuntime: jest.fn((row) => ({
    id: row.config_key,
    dbProviderId: row.id,
    tenantId: row.tenant_id,
    bindPassword: 'secret',
    emailDomain: 'tech-bridge.biz',
    loginDomains: ['tech-bridge.biz'],
    defaultRoleName: 'TENANT_ADMIN',
    searchBase: 'DC=x',
  })),
}));

const userRepo = await import('../repositories/user.repository.js');
const externalIdentityRepo = await import('../repositories/external-identity.repository.js');
const roleRepo = await import('../repositories/role.repository.js');
const sessionRepo = await import('../repositories/session.repository.js');
const { searchDirectoryUsers } = await import('../lib/ldap/directory-search.js');
const {
  upsertSyncedUser,
  runSyncForProvider,
  cascadeSoftDeleteProviderUsers,
  clearSyncInFlightForTests,
} = await import('../services/ldap-sync.service.js');

const provider = {
  id: 'tech-bridge',
  tenantId: 'tenant-1',
  emailDomain: 'tech-bridge.biz',
  loginDomains: ['tech-bridge.biz'],
  defaultRoleName: 'TENANT_ADMIN',
};

const ldapUser = {
  dn: 'CN=jdoe,DC=tech-bridge,DC=biz',
  externalSubject: 'guid-jdoe',
  username: 'jdoe',
  email: 'jdoe@tech-bridge.biz',
  displayName: 'Jane Doe',
  organization: 'Tech Bridge',
  groups: [],
  attributes: { company: 'Tech Bridge' },
  disabled: false,
};

describe('ldap-sync.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearSyncInFlightForTests();
  });

  test('upsertSyncedUser creates new ldap user with organization', async () => {
    externalIdentityRepo.findByProviderSubjectAny.mockResolvedValue(null);
    userRepo.findByEmail.mockResolvedValue(null);
    userRepo.findByUsername.mockResolvedValue(null);
    userRepo.createUser.mockResolvedValue({
      id: 'u-new',
      identity_source: 'ldap',
    });
    roleRepo.findByName.mockResolvedValue({ id: 'role-1', status: 'active' });

    const result = await upsertSyncedUser(provider, 'prov-1', ldapUser);

    expect(result).toBe('created');
    expect(userRepo.createUser).toHaveBeenCalledWith(
      'tenant-1',
      expect.objectContaining({
        username: 'jdoe',
        email: 'jdoe@tech-bridge.biz',
        organization: 'Tech Bridge',
        identitySource: 'ldap',
      })
    );
    expect(externalIdentityRepo.upsertLdapIdentity).toHaveBeenCalled();
    expect(roleRepo.assignUserRole).toHaveBeenCalledWith('u-new', 'role-1', null);
  });

  test('upsertSyncedUser skips when email owned by local account', async () => {
    externalIdentityRepo.findByProviderSubjectAny.mockResolvedValue(null);
    userRepo.findByEmail.mockResolvedValue({
      id: 'local-1',
      tenant_id: 'tenant-1',
      identity_source: 'local',
    });

    const result = await upsertSyncedUser(provider, 'prov-1', ldapUser);
    expect(result).toBe('skipped');
    expect(userRepo.createUser).not.toHaveBeenCalled();
  });

  test('upsertSyncedUser revives soft-deleted user', async () => {
    externalIdentityRepo.findByProviderSubjectAny.mockResolvedValue({
      id: 'ei-1',
      user_id: 'u-old',
      deleted_at: new Date(),
    });
    userRepo.findByIdAny.mockResolvedValue({
      id: 'u-old',
      deleted_at: new Date(),
      identity_source: 'ldap',
    });
    userRepo.reviveAndUpdateUser.mockResolvedValue({ id: 'u-old', status: 'active' });

    const result = await upsertSyncedUser(provider, 'prov-1', ldapUser);
    expect(result).toBe('updated');
    expect(userRepo.reviveAndUpdateUser).toHaveBeenCalledWith(
      'tenant-1',
      'u-old',
      expect.objectContaining({ organization: 'Tech Bridge' })
    );
  });

  test('runSyncForProvider soft-deletes users missing from AD', async () => {
    searchDirectoryUsers.mockResolvedValue([ldapUser]);
    externalIdentityRepo.findByProviderSubjectAny.mockResolvedValue(null);
    userRepo.findByEmail.mockResolvedValue(null);
    userRepo.findByUsername.mockResolvedValue(null);
    userRepo.createUser.mockResolvedValue({ id: 'u-new', identity_source: 'ldap' });
    roleRepo.findByName.mockResolvedValue(null);

    externalIdentityRepo.softDeleteIdentitiesNotInSubjects.mockResolvedValue([
      { id: 'ei-gone', user_id: 'u-gone' },
    ]);
    externalIdentityRepo.countOtherActiveLdapIdentities.mockResolvedValue(0);
    userRepo.findById.mockResolvedValue({
      id: 'u-gone',
      identity_source: 'ldap',
    });
    userRepo.softDeleteUser.mockResolvedValue({ id: 'u-gone' });

    const stats = await runSyncForProvider({
      id: 'prov-1',
      config_key: 'tech-bridge',
      tenant_id: 'tenant-1',
      is_enabled: true,
      config: {},
    });

    expect(stats.created).toBe(1);
    expect(stats.removed).toBe(1);
    expect(externalIdentityRepo.softDeleteIdentitiesNotInSubjects).toHaveBeenCalledWith(
      'prov-1',
      ['guid-jdoe']
    );
    expect(userRepo.softDeleteUser).toHaveBeenCalledWith('tenant-1', 'u-gone');
    expect(sessionRepo.revokeAllActiveSessionsForUser).toHaveBeenCalledWith(
      'u-gone',
      'ldap_sync_removed'
    );
  });

  test('cascadeSoftDeleteProviderUsers soft-deletes orphaned ldap users', async () => {
    externalIdentityRepo.softDeleteAllIdentitiesForProvider.mockResolvedValue([
      { id: 'ei-1', user_id: 'u-1' },
    ]);
    externalIdentityRepo.countOtherActiveLdapIdentities.mockResolvedValue(0);
    userRepo.findById.mockResolvedValue({ id: 'u-1', identity_source: 'ldap' });
    userRepo.softDeleteUser.mockResolvedValue({ id: 'u-1' });

    const result = await cascadeSoftDeleteProviderUsers('tenant-1', 'prov-1');
    expect(result).toEqual({ identities: 1, users: 1 });
    expect(userRepo.softDeleteUser).toHaveBeenCalledWith('tenant-1', 'u-1');
  });
});

describe('mapDirectoryEntry company', () => {
  test('maps company to organization', async () => {
    const { mapDirectoryEntry } = await import('../lib/ldap/map-entry.js');
    const mapped = mapDirectoryEntry({
      dn: 'CN=a,DC=x',
      sAMAccountName: 'alice',
      mail: 'alice@x.com',
      company: 'Acme Corp',
      objectGUID: Buffer.from('0123456789abcdef'),
    });
    expect(mapped.organization).toBe('Acme Corp');
    expect(mapped.attributes.company).toBe('Acme Corp');
  });
});
