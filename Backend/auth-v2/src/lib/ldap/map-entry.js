import { AppError } from '../app-error.js';
import {
  firstAttr,
  isAdAccountDisabled,
  resolveExternalSubject,
} from './guid.js';

export const DIRECTORY_SEARCH_ATTRIBUTES = [
  'dn',
  'objectGUID',
  'entryUUID',
  'sAMAccountName',
  'userPrincipalName',
  'mail',
  'displayName',
  'cn',
  'userAccountControl',
  'memberOf',
  'department',
  'title',
  'company',
];

/**
 * Map an ldapts search entry to a normalized directory user profile.
 */
export function mapDirectoryEntry(entry) {
  const attributes = { ...entry };
  const dn = entry.dn || firstAttr(entry, 'dn');
  attributes.dn = dn;

  const uac = firstAttr(entry, 'userAccountControl');
  const disabled = uac != null ? isAdAccountDisabled(uac) : false;

  const externalSubject = resolveExternalSubject(attributes);
  if (!externalSubject) {
    throw new AppError('Directory user missing stable identifier', 503, 'LDAP_ERROR');
  }

  const username =
    firstAttr(entry, 'sAMAccountName') ||
    firstAttr(entry, 'uid') ||
    null;
  const email = firstAttr(entry, 'mail') || firstAttr(entry, 'userPrincipalName') || null;
  const displayName =
    firstAttr(entry, 'displayName') || firstAttr(entry, 'cn') || username;
  const organization = firstAttr(entry, 'company') || null;

  let groups = firstAttr(entry, 'memberOf');
  if (groups != null && !Array.isArray(groups)) groups = [groups];
  if (Array.isArray(entry.memberOf)) groups = entry.memberOf;

  return {
    dn,
    externalSubject,
    username: username ? String(username) : null,
    email: email ? String(email).toLowerCase() : null,
    displayName: displayName ? String(displayName) : null,
    organization: organization ? String(organization).trim() : null,
    disabled,
    userAccountControl: uac != null ? parseInt(uac, 10) : null,
    groups: groups || [],
    attributes: {
      company: organization,
      department: firstAttr(entry, 'department') || null,
      title: firstAttr(entry, 'title') || null,
      userPrincipalName: firstAttr(entry, 'userPrincipalName') || null,
    },
  };
}
