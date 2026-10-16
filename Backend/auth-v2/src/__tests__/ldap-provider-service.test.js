import { jest } from '@jest/globals';

const listLdapByTenant = jest.fn();
const findLdapByIdForTenant = jest.fn();
const findByConfigKey = jest.fn();
const findLoginDomainConflicts = jest.fn();
const createLdapProvider = jest.fn();
const updateLdapProvider = jest.fn();
const softDeleteLdapProvider = jest.fn();
const listAllEnabledLdap = jest.fn();
const recordAudit = jest.fn();

jest.unstable_mockModule('../repositories/auth-provider.repository.js', () => ({
  listLdapByTenant,
  findLdapByIdForTenant,
  findByConfigKey,
  findLoginDomainConflicts,
  createLdapProvider,
  updateLdapProvider,
  softDeleteLdapProvider,
  listAllEnabledLdap,
}));
jest.unstable_mockModule('../services/audit.service.js', () => ({
  recordAudit,
}));
jest.unstable_mockModule('../services/ldap-sync.service.js', () => ({
  enqueueProviderSync: jest.fn(),
  cascadeSoftDeleteProviderUsers: jest.fn().mockResolvedValue({ identities: 0, users: 0 }),
  runSyncForProviderId: jest.fn(),
}));

const { createProvider, updateProvider, deleteProvider } = await import(
  '../services/ldap-provider.service.js'
);
const { ConflictError, NotFoundError, ValidationError } = await import('../lib/app-error.js');

const baseBody = {
  configKey: 'tb',
  name: 'TB AD',
  url: 'ldap://192.168.0.1:389',
  bindDN: 'CN=reader,DC=x',
  bindPassword: 'secret',
  searchBase: 'DC=x',
  userFilter: '(&(objectClass=user)(sAMAccountName={{username}}))',
  authMode: 'direct',
  loginDomains: ['x.com'],
};

describe('ldap-provider.service CRUD', () => {
  const req = {};

  beforeEach(() => {
    jest.clearAllMocks();
    recordAudit.mockResolvedValue(undefined);
    listAllEnabledLdap.mockResolvedValue([]);
    findLoginDomainConflicts.mockResolvedValue([]);
  });

  test('create stores encrypted password and returns public shape', async () => {
    findByConfigKey.mockResolvedValue(null);
    createLdapProvider.mockImplementation(async (payload) => ({
      id: 'p1',
      tenant_id: 't1',
      name: payload.name,
      config_key: payload.configKey,
      is_enabled: true,
      config: payload.config,
      created_at: new Date(),
      updated_at: new Date(),
    }));

    const result = await createProvider('t1', baseBody, req);

    expect(createLdapProvider).toHaveBeenCalled();
    const saved = createLdapProvider.mock.calls[0][0];
    expect(saved.config.bindPasswordEnc).toBeTruthy();
    expect(saved.config.bindPasswordEnc).not.toContain('secret');
    expect(result.hasBindPassword).toBe(true);
    expect(result.bindPassword).toBeUndefined();
    expect(result.configKey).toBe('tb');
  });

  test('create rejects domain conflict', async () => {
    findByConfigKey.mockResolvedValue(null);
    findLoginDomainConflicts.mockResolvedValue([
      { domain: 'x.com', configKey: 'other', providerId: 'p2' },
    ]);
    await expect(createProvider('t1', baseBody, req)).rejects.toBeInstanceOf(ConflictError);
  });

  test('update keeps password when omitted', async () => {
    findLdapByIdForTenant.mockResolvedValue({
      id: 'p1',
      tenant_id: 't1',
      name: 'TB AD',
      config_key: 'tb',
      is_enabled: true,
      config: {
        url: 'ldap://192.168.0.1:389',
        bindDN: 'CN=reader,DC=x',
        bindPasswordEnc: 'iv.tag.data',
        searchBase: 'DC=x',
        userFilter: '(&(objectClass=user)(sAMAccountName={{username}}))',
        authMode: 'direct',
        loginDomains: ['x.com'],
      },
    });
    updateLdapProvider.mockImplementation(async (_t, _id, payload) => ({
      id: 'p1',
      tenant_id: 't1',
      name: payload.name,
      config_key: 'tb',
      is_enabled: true,
      config: payload.config,
      created_at: new Date(),
      updated_at: new Date(),
    }));

    // encrypt will replace if we pass password; omit password to keep enc
    // Our mock has fake enc - update will call encrypt only if password set
    // When omit password, buildConfigPayload keeps existingEnc
    await updateProvider('t1', 'p1', { name: 'Renamed' }, req);

    const saved = updateLdapProvider.mock.calls[0][2];
    expect(saved.config.bindPasswordEnc).toBe('iv.tag.data');
    expect(saved.name).toBe('Renamed');
  });

  test('delete missing provider', async () => {
    findLdapByIdForTenant.mockResolvedValue(null);
    await expect(deleteProvider('t1', 'missing', req)).rejects.toBeInstanceOf(NotFoundError);
  });

  test('create validation error', async () => {
    await expect(
      createProvider('t1', { ...baseBody, url: 'bad' }, req)
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
