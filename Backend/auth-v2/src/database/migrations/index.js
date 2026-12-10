import { statements as removeDroppedCatalogPermissions } from './20261120124000_remove_dropped_catalog_permissions.js';
import { statements as tbpamIdentitiesAndQueue } from './20261123100000_tbpam_identities_and_queue.js';
import { statements as purgeLicensePermissionKeys } from './20261126140000_purge_license_permission_keys.js';
import { runSeedGuacAdminUser } from './20261203120000_seed_guac_admin_user.js';
import { statements as tbiamProduct } from './20261209120000_tbiam_product.js';

/** Filename order. Startup runs these after pool.js schema migrations and before seeds. */
export const fileMigrations = [
  ...removeDroppedCatalogPermissions,
  ...tbpamIdentitiesAndQueue,
  ...purgeLicensePermissionKeys,
  ...tbiamProduct,
];

/** Data migrations needing JS (e.g. password hashing); run after runSeeds(). */
export const asyncMigrations = [runSeedGuacAdminUser];


