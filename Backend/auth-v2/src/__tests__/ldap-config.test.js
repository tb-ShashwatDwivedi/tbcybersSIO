import { validateLdapProviderInput } from '../lib/ldap/validate-provider-fields.js';
import { normalizeProviderTls } from '../lib/ldap/normalize-tls.js';
import { encryptSecret, decryptSecret } from '../lib/secret-crypto.js';
import {
  setLdapProvidersForTests,
  resetLdapRegistryForTests,
  resolveProviderByLoginDomain,
  resolveProviderById,
  isLdapEnabled,
} from '../config/ldap-registry.js';

describe('ldap provider field validation', () => {
  test('accepts valid provider', () => {
    const fields = validateLdapProviderInput(baseBody());
    expect(fields.configKey).toBe('tech-bridge');
    expect(fields.loginDomains).toEqual(['tech-bridge.biz']);
  });

  test('rejects ldaps tls with ldap url', () => {
    expect(() =>
      validateLdapProviderInput(baseBody({ url: 'ldap://192.168.0.146:389', tls: 'ldaps' }))
    ).toThrow(/ldaps:\/\/ URL/);
  });

  test('normalizeProviderTls coerces ldap url ldaps to none', () => {
    expect(normalizeProviderTls('ldap://x:389', 'ldaps')).toBe('none');
    expect(normalizeProviderTls('ldaps://x:636', 'none')).toBe('ldaps');
  });

  test('rejects invalid url', () => {
    expect(() => validateLdapProviderInput(baseBody({ url: 'http://bad' }))).toThrow(
      /ldap:\/\//
    );
  });

  test('rejects missing username placeholder', () => {
    expect(() =>
      validateLdapProviderInput(baseBody({ userFilter: '(objectClass=user)' }))
    ).toThrow(/\{\{username\}\}/);
  });

  test('rejects bad configKey', () => {
    expect(() => validateLdapProviderInput(baseBody({ configKey: 'bad key!' }))).toThrow(
      /configKey/
    );
  });

  test('update may omit password', () => {
    const fields = validateLdapProviderInput(baseBody({ bindPassword: undefined }), {
      requirePassword: false,
    });
    expect(fields.bindPassword).toBeUndefined();
  });
});

describe('secret crypto', () => {
  test('round-trip encrypt decrypt', () => {
    const enc = encryptSecret('s3cret');
    expect(enc).not.toContain('s3cret');
    expect(decryptSecret(enc)).toBe('s3cret');
  });
});

describe('ldap registry', () => {
  afterEach(() => {
    resetLdapRegistryForTests();
  });

  test('resolve by domain and id', () => {
    setLdapProvidersForTests([
      {
        id: 'tb',
        dbProviderId: 'uuid-1',
        tenantId: 't1',
        loginDomains: ['tech-bridge.biz'],
        url: 'ldap://x',
        bindDN: 'cn=x',
        bindPassword: 'y',
      },
    ]);
    expect(isLdapEnabled()).toBe(true);
    expect(resolveProviderByLoginDomain('tech-bridge.biz')?.id).toBe('tb');
    expect(resolveProviderById('tb')?.dbProviderId).toBe('uuid-1');
    expect(resolveProviderById('uuid-1')?.id).toBe('tb');
    expect(resolveProviderByLoginDomain('other.com')).toBeNull();
  });
});

function baseBody(overrides = {}) {
  return {
    configKey: 'tech-bridge',
    name: 'Tech Bridge',
    url: 'ldap://192.168.0.146:389',
    bindDN: 'CN=reader,CN=Users,DC=example,DC=com',
    bindPassword: 'plain',
    searchBase: 'DC=example,DC=com',
    userFilter: '(&(objectClass=user)(sAMAccountName={{username}}))',
    authMode: 'direct',
    loginDomains: ['tech-bridge.biz'],
    ...overrides,
  };
}
