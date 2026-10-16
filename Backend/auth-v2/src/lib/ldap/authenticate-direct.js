import fs from 'fs';
import { AppError, UnauthorizedError } from '../app-error.js';
import { buildUserFilter } from './escape-filter.js';
import { createLdapClient, withServiceBind } from './client.js';
import { DIRECTORY_SEARCH_ATTRIBUTES, mapDirectoryEntry } from './map-entry.js';

async function verifyUserBind(provider, userDn, password) {
  const client = createLdapClient(provider);
  try {
    if (provider.tls === 'starttls') {
      await client.startTLS(
        provider.caFile
          ? { ca: fs.readFileSync(provider.caFile), rejectUnauthorized: true }
          : { rejectUnauthorized: true }
      );
    }
    await client.bind(userDn, password);
    await client.unbind();
    return true;
  } catch {
    try {
      await client.unbind();
    } catch {
      /* ignore */
    }
    return false;
  }
}

/**
 * Direct LDAP auth: service search + user bind.
 * @returns {Promise<object>} mapped LDAP user profile
 */
export async function authenticateDirect(provider, username, password) {
  if (!username || !password) {
    throw new UnauthorizedError('Invalid credentials');
  }

  const filter = buildUserFilter(provider.userFilter, username);

  let profile;
  try {
    profile = await withServiceBind(provider, async (client) => {
      const { searchEntries } = await client.search(provider.searchBase, {
        scope: 'sub',
        filter,
        attributes: DIRECTORY_SEARCH_ATTRIBUTES,
        sizeLimit: 2,
      });

      if (!searchEntries || searchEntries.length === 0) {
        throw new UnauthorizedError('Invalid credentials');
      }
      if (searchEntries.length > 1) {
        throw new UnauthorizedError('Invalid credentials');
      }

      return mapDirectoryEntry(searchEntries[0]);
    });
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof AppError) throw err;
    throw new AppError('Directory service unavailable', 503, 'LDAP_UNAVAILABLE');
  }

  const bound = await verifyUserBind(provider, profile.dn, password);
  if (!bound) {
    throw new UnauthorizedError('Invalid credentials');
  }

  return profile;
}

/** Injectable for tests */
export const ldapAuthHooks = {
  authenticateDirect,
};
