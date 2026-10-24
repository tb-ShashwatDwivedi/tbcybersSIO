import { query } from '../pool.js';
import { env } from '../../config/env.js';
import { logger } from '../../logger/logger.js';

const SCHEMA = env.pgSchema;

/** Licensable products aligned with legacy numeric product_id (UI + gateway). */
const LICENSE_PRODUCTS = [
  { code: 'tbsiem', name: 'tbSIEM', legacy_product_id: 1 },
  { code: 'tbsyslog', name: 'TB Syslog', legacy_product_id: 2 },
  { code: 'tbueba', name: 'tbUEBA', legacy_product_id: 3 },
  { code: 'tbsoar', name: 'tbSOAR', legacy_product_id: 4 },
  { code: 'tbva', name: 'tbVA', legacy_product_id: 5 },
  { code: 'cybersio', name: 'CyberSIO IAM', legacy_product_id: 6 },
  { code: 'tbnac', name: 'tbNAC', legacy_product_id: 7 },
  { code: 'tbpatch', name: 'tbPatch', legacy_product_id: 8 },
  { code: 'tbpam', name: 'tbPAM', legacy_product_id: 9 },
  { code: 'astraai', name: 'Astra AI', legacy_product_id: 10 },
];

export async function seedLicenseProducts() {
  for (const row of LICENSE_PRODUCTS) {
    await query(
      `INSERT INTO ${SCHEMA}.products (code, name, description, legacy_product_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (code) DO UPDATE SET
         name = EXCLUDED.name,
         legacy_product_id = EXCLUDED.legacy_product_id,
         updated_at = now()`,
      [row.code, row.name, `Licensable product ${row.name}`, row.legacy_product_id],
      { isWrite: true }
    );
  }
  logger.info('License product catalog synced', { count: LICENSE_PRODUCTS.length });
}
