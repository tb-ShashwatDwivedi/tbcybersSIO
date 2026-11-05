import { AppError } from '../app-error.js';
import { withServiceBind } from './client.js';
import { DIRECTORY_SEARCH_ATTRIBUTES, mapDirectoryEntry } from './map-entry.js';

/** Default: AD user objects that are not account-disabled (UAC ACCOUNTDISABLE bit). */
export const DEFAULT_SYNC_FILTER =
  '(&(objectClass=user)(!(userAccountControl:1.2.840.113556.1.4.803:=2)))';

const PAGE_SIZE = 500;

/**
 * Paged directory search for sync. Yields/returns mapped profiles (skips disabled if still present).
 * @param {object} provider runtime provider (decrypted bindPassword)
 * @returns {Promise<object[]>}
 */
export async function searchDirectoryUsers(provider) {
  const filter = provider.syncFilter || DEFAULT_SYNC_FILTER;
  const searchBase = provider.searchBase;
  if (!searchBase) {
    throw new AppError('LDAP provider missing searchBase', 500, 'LDAP_CONFIG_ERROR');
  }

  const profiles = [];

  try {
    await withServiceBind(provider, async (client) => {
      for await (const page of client.searchPaginated(searchBase, {
        scope: 'sub',
        filter,
        attributes: DIRECTORY_SEARCH_ATTRIBUTES,
        paged: { pageSize: PAGE_SIZE },
      })) {
        for (const entry of page.searchEntries || []) {
          try {
            const mapped = mapDirectoryEntry(entry);
            if (mapped.disabled) continue;
            if (!mapped.username) continue;
            profiles.push(mapped);
          } catch (err) {
            // skip entries without stable id
            if (err.code !== 'LDAP_ERROR') throw err;
          }
        }
      }
    });
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError('Directory search failed', 503, 'LDAP_UNAVAILABLE');
  }

  return profiles;
}
