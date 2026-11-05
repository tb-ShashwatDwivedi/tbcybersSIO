import { reloadLdapRegistryFromDb, getLdapProviders } from '../config/ldap-registry.js';
import { logger } from '../logger/logger.js';

/**
 * Load enabled LDAP providers from database into runtime registry.
 * Env LDAP_CONFIGS is no longer the source of truth (UI/DB CRUD).
 */
export async function syncLdapProvidersFromEnv() {
  const providers = await reloadLdapRegistryFromDb();
  if (!providers.length) {
    logger.info('No enabled LDAP providers in database');
  }
  return { count: providers.length };
}

export function listRuntimeLdapProviders() {
  return getLdapProviders();
}
