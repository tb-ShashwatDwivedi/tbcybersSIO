/**
 * RFC 4515 LDAP filter value escaping.
 * Escape before interpolating user input into filters.
 */
export function escapeLdapFilterValue(value) {
  if (value == null) return '';
  const s = String(value);
  let out = '';
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    const code = s.charCodeAt(i);
    switch (c) {
      case '*':
        out += '\\2a';
        break;
      case '(':
        out += '\\28';
        break;
      case ')':
        out += '\\29';
        break;
      case '\\':
        out += '\\5c';
        break;
      case '\0':
        out += '\\00';
        break;
      default:
        if (code < 0x20 || code > 0x7e) {
          out += `\\${code.toString(16).padStart(2, '0')}`;
        } else {
          out += c;
        }
    }
  }
  return out;
}

/**
 * Replace {{username}} in filter template with escaped username.
 */
export function buildUserFilter(template, username) {
  return template.replaceAll('{{username}}', escapeLdapFilterValue(username));
}
