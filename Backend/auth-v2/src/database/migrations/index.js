import { statements as removeDroppedCatalogPermissions } from './20261120124000_remove_dropped_catalog_permissions.js';
import { statements as tbpamIdentitiesAndQueue } from './20261123100000_tbpam_identities_and_queue.js';

/** Filename order. Startup runs these after pool.js schema migrations and before seeds. */
export const fileMigrations = [
  ...removeDroppedCatalogPermissions,
  ...tbpamIdentitiesAndQueue,
];
