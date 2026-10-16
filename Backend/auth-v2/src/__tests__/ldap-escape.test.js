import { escapeLdapFilterValue, buildUserFilter } from '../lib/ldap/escape-filter.js';
import { isAdAccountDisabled, objectGuidToUuid } from '../lib/ldap/guid.js';

describe('ldap escape and guid', () => {
  test('escapes filter metacharacters', () => {
    expect(escapeLdapFilterValue('a*b(c)d\\e')).toBe('a\\2ab\\28c\\29d\\5ce');
  });

  test('malicious username cannot break filter', () => {
    const filter = buildUserFilter(
      '(&(objectClass=user)(sAMAccountName={{username}}))',
      'admin)(|(objectClass=*))'
    );
    expect(filter).toBe(
      '(&(objectClass=user)(sAMAccountName=admin\\29\\28|\\28objectClass=\\2a\\29\\29))'
    );
    expect(filter).not.toContain('(|(objectClass=*))');
  });

  test('AD disabled bit', () => {
    expect(isAdAccountDisabled(512)).toBe(false);
    expect(isAdAccountDisabled(514)).toBe(true);
    expect(isAdAccountDisabled('66050')).toBe(true);
  });

  test('objectGUID to uuid', () => {
    const buf = Buffer.from([
      0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x10,
    ]);
    const uuid = objectGuidToUuid(buf);
    expect(uuid).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
    );
  });
});
