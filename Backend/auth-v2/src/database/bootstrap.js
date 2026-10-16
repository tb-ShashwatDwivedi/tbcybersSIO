import { env } from '../config/env.js';
import { logger } from '../logger/logger.js';
import { seedPermissions, purgeLegacyTbiamPermissions } from './seeds/permission-catalog.js';
import { seedDefaults } from './seeds/defaults.js';
import {
  syncPlatformSuperAdminPermissions,
  repairOpenApiPlaceholderRoleNames,
  ensureTenantAdminRoles,
  syncTenantAdminPermissions,
} from '../services/tenant.service.js';
import { syncLdapProvidersFromEnv } from '../services/ldap-provider-sync.service.js';

/** Seeds only — schema DDL runs from pool.js `tables` / `migrations`. */
export async function runSeeds() {
  logger.info('Running database seeds', { schema: env.pgSchema });
  await seedPermissions();
  await purgeLegacyTbiamPermissions();
  await seedDefaults();
  await syncPlatformSuperAdminPermissions();
  await repairOpenApiPlaceholderRoleNames();
  await ensureTenantAdminRoles();
  await syncTenantAdminPermissions();
  await syncLdapProvidersFromEnv();
}
