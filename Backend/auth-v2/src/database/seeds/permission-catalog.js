import { query } from '../pool.js';
import { env } from '../../config/env.js';
import { logger } from '../../logger/logger.js';
import { CYBERSIO_PRODUCT_CODE } from '../../config/constants.js';

const SCHEMA = env.pgSchema;

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function expandActions(actionText) {
  const parts = actionText.split(',').map((p) => p.trim()).filter(Boolean);
  const actions = new Set();

  for (const part of parts) {
    const upper = part.toUpperCase();
    if (upper === 'CRUD') {
      ['create', 'read', 'update', 'delete'].forEach((a) => actions.add(a));
      continue;
    }
    if (upper.startsWith('CRUD ')) {
      const resource = slugify(part.slice(5));
      ['create', 'read', 'update', 'delete'].forEach((a) => actions.add(`${resource}.${a}`));
      continue;
    }

    const map = {
      'READ': 'read',
      'CREATE': 'create',
      'UPDATE': 'update',
      'DELETE': 'delete',
      'EXPORT': 'export',
      'BULK UPLOAD': 'bulk_upload',
      'OPEN': 'open',
      'CLOSE': 'close',
      'ASSIGN OWNER': 'assign_owner',
      'RUN PLAYBOOK': 'run_playbook',
      'CHANGE SEVERITY': 'change_severity',
      'CHANGE TLP': 'change_tlp',
      'ADD COMMENT': 'add_comment',
      'TEST ASSETS': 'test_assets',
      'OPEN IN DESIGNER': 'open_in_designer',
      'TOGGLE STATUS': 'toggle_status',
      'TOGGLE STATUS (ON/OFF)': 'toggle_status',
      'GENERATE REPORTS': 'generate_reports',
      'SCHEDULE REPORTS': 'schedule_reports',
      'CONFIGURE REPORTS': 'configure_reports',
      'UPDATE SCHEDULE': 'update_schedule',
      'DELETE SCHEDULE': 'delete_schedule',
      'FORCE TRAIN BASELINE': 'force_train_baseline',
      'ADD BASELINE': 'add_baseline',
      'CREATE PLAYBOOK': 'create_playbook',
      'CRUD ASSETS': 'crud_assets',
    };

    if (map[upper]) {
      actions.add(map[upper]);
      continue;
    }

    if (upper.includes('CRUD')) {
      ['create', 'read', 'update', 'delete'].forEach((a) => actions.add(a));
      continue;
    }

    actions.add(slugify(part));
  }

  return [...actions];
}

const CATALOG = [
  {
    product: 'tbsiem',
    resources: [
      { name: 'ng_siem_dashboard', permissions: ['CRUD AD Connection', 'CRUD Policies', 'CRUD MISP', 'Add Baseline', 'Force Train Baseline'] },
      { name: 'dashboard', permissions: ['Read'] },
      { name: 'geolocation_map', permissions: ['Read'] },
      { name: 'discover', permissions: ['Create Dashboard'] },
      { name: 'security_events', permissions: ['Read', 'Export'] },
      { name: 'mitre_attack', permissions: ['Read', 'Export'] },
      { name: 'cdb', permissions: ['CRUD', 'Bulk Upload', 'Export'] },
      { name: 'pci_dss', permissions: ['Read', 'Export'] },
      { name: 'nist', permissions: ['Read', 'Export'] },
      { name: 'gdpr', permissions: ['Read', 'Export'] },
      { name: 'hipaa', permissions: ['Read', 'Export'] },
      { name: 'soc_2', permissions: ['Read', 'Export'] },
      { name: 'gpg13', permissions: ['Read', 'Export'] },
      { name: 'dpdp', permissions: ['Read', 'Export'] },
      { name: 'cert_in', permissions: ['Create', 'Update'] },
      { name: 'sca', permissions: ['Read', 'Export'] },
      { name: 'malware', permissions: ['Read', 'Export'] },
      { name: 'fim', permissions: ['Read', 'Export'] },
      { name: 'aws', permissions: ['Read', 'Export'] },
      { name: 'google_cloud', permissions: ['Read', 'Export'] },
      { name: 'docker', permissions: ['Read', 'Export'] },
      { name: 'github', permissions: ['Read', 'Export'] },
      { name: 'office_365', permissions: ['Read', 'Export'] },
      { name: 'index_management', permissions: ['Read', 'Delete', 'Open', 'Close'] },
      { name: 'index_policies', permissions: ['CRUD'] },
      { name: 'snapshot_policies', permissions: ['CRUD'] },
      { name: 'snapshot', permissions: ['CRUD'] },
      { name: 'repository', permissions: ['CRUD'] },
      { name: 'event_forwarding_policies', permissions: ['CRUD', 'Toggle Status (On/Off)'] },
      { name: 'inventory_overview', permissions: ['Read'] },
      { name: 'agent_summary', permissions: ['Read'] },
      { name: 'network_source_management', permissions: ['CRUD', 'Bulk Upload'] },
      { name: 'rules', permissions: ['Read', 'Export'] },
      { name: 'rule_files', permissions: ['Delete', 'Create', 'Export'] },
      { name: 'decoder', permissions: ['Read', 'Export'] },
      { name: 'decoder_files', permissions: ['Delete', 'Read', 'Create'] },
      { name: 'status', permissions: ['Read'] },
      { name: 'connector', permissions: ['CRUD'] },
      { name: 'custom_dashboard', permissions: ['CRUD'] },
      { name: 'visualization', permissions: ['CRUD'] },
      { name: 'generate_reports', permissions: ['Export', 'Delete'] },
      { name: 'schedule_reports', permissions: ['CRUD', 'Toggle Status'] },
      { name: 'role', permissions: ['CRUD'] },
      { name: 'permission', permissions: ['CRUD'] },
      { name: 'profile', permissions: ['CRUD'] },
    ],
  },
  {
    product: 'tbsoar',
    resources: [
      { name: 'dashboard', permissions: ['Read'] },
      { name: 'integration', permissions: ['Read', 'CRUD Assets', 'Test Assets'] },
      { name: 'incident', permissions: ['Create', 'Read', 'Assign Owner', 'Run Playbook', 'Update Status', 'Change Severity', 'Change TLP', 'Add Comment'] },
      { name: 'playbook', permissions: ['Create Playbook', 'Open in Designer'] },
      { name: 'report', permissions: ['Generate Reports', 'Schedule Reports', 'Configure Reports', 'Toggle Schedule', 'Update Schedule', 'Delete Schedule'] },
      { name: 'audit_log', permissions: ['Read'] },
      { name: 'role', permissions: ['CRUD'] },
      { name: 'permission', permissions: ['CRUD'] },
      { name: 'profile', permissions: ['CRUD'] },
    ],
  },
  {
    product: CYBERSIO_PRODUCT_CODE,
    resources: [
      { name: 'dashboard', permissions: ['Read'] },
      { name: 'ai_soc', permissions: ['Read'] },
      { name: 'audit_log', permissions: ['Read', 'Export'] },
      { name: 'report', permissions: ['Read', 'Update', 'Delete', 'Export'] },
      { name: 'schedule_report', permissions: ['CRUD', 'Toggle Status'] },
      { name: 'report_history', permissions: ['Read', 'Delete', 'Export'] },
      { name: 'asset', permissions: ['CRUD'] },
      { name: 'user', permissions: ['CRUD'] },
      { name: 'role', permissions: ['CRUD'] },
      { name: 'permission', permissions: ['CRUD'] },
      { name: 'group', permissions: ['CRUD'] },
      { name: 'profile', permissions: ['CRUD'] },
      { name: 'scope', permissions: ['CRUD'] },
      { name: 'policy', permissions: ['CRUD'] },
      { name: 'tenant', permissions: ['CRUD'] },
      { name: 'notification', permissions: ['Read', 'Configure'] },
      { name: 'ldap', permissions: ['CRUD'] },
      { name: 'authorization', permissions: ['Read'] },
    ],
  },
];

async function upsertProduct(code, name) {
  await query(
    `INSERT INTO ${SCHEMA}.products (code, name, description)
     VALUES ($1, $2, $3)
     ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, updated_at = now()`,
    [code, name, name],
    { isWrite: true }
  );
  const res = await query(`SELECT id FROM ${SCHEMA}.products WHERE code = $1`, [code]);
  return res.rows[0].id;
}

async function upsertResource(productId, code, name) {
  await query(
    `INSERT INTO ${SCHEMA}.resources (product_id, code, name)
     VALUES ($1, $2, $3)
     ON CONFLICT (product_id, code) DO UPDATE SET name = EXCLUDED.name, updated_at = now()`,
    [productId, code, name],
    { isWrite: true }
  );
  const res = await query(
    `SELECT id FROM ${SCHEMA}.resources WHERE product_id = $1 AND code = $2`,
    [productId, code]
  );
  return res.rows[0].id;
}

async function upsertAction(code) {
  await query(
    `INSERT INTO ${SCHEMA}.actions (code, description)
     VALUES ($1, $2)
     ON CONFLICT (code) DO NOTHING`,
    [code, code],
    { isWrite: true }
  );
  const res = await query(`SELECT id FROM ${SCHEMA}.actions WHERE code = $1`, [code]);
  return res.rows[0].id;
}

async function upsertPermission(productId, resourceId, actionId, permissionKey) {
  await query(
    `INSERT INTO ${SCHEMA}.permissions (product_id, resource_id, action_id, permission_key, description)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (permission_key) DO NOTHING`,
    [productId, resourceId, actionId, permissionKey, permissionKey],
    { isWrite: true }
  );
}

/** Remove deprecated tbiam product and permissions (replaced by cybersio.*). */
export async function purgeLegacyTbiamPermissions() {
  const legacy = await query(
    `SELECT id FROM ${SCHEMA}.permissions WHERE permission_key LIKE 'tbiam.%'`
  );
  if (legacy.rows.length === 0) {
    const product = await query(`SELECT id FROM ${SCHEMA}.products WHERE code = 'tbiam'`);
    if (product.rows[0]) {
      await query(`DELETE FROM ${SCHEMA}.resources WHERE product_id = $1`, [product.rows[0].id], { isWrite: true });
      await query(`DELETE FROM ${SCHEMA}.products WHERE code = 'tbiam'`, [], { isWrite: true });
    }
    return;
  }

  const ids = legacy.rows.map((r) => r.id);
  await query(
    `DELETE FROM ${SCHEMA}.role_permissions WHERE permission_id = ANY($1::uuid[])`,
    [ids],
    { isWrite: true }
  );
  await query(
    `DELETE FROM ${SCHEMA}.permissions WHERE permission_key LIKE 'tbiam.%'`,
    [],
    { isWrite: true }
  );

  const product = await query(`SELECT id FROM ${SCHEMA}.products WHERE code = 'tbiam'`);
  if (product.rows[0]) {
    await query(`DELETE FROM ${SCHEMA}.resources WHERE product_id = $1`, [product.rows[0].id], { isWrite: true });
    await query(`DELETE FROM ${SCHEMA}.products WHERE code = 'tbiam'`, [], { isWrite: true });
  }

  logger.info('Removed legacy tbiam permissions', { count: ids.length });
}

export async function seedPermissions() {
  const productNames = {
    tbsiem: 'tbSIEM',
    tbsoar: 'tbSOAR',
    cybersio: 'CyberSIO',
  };

  let count = 0;

  for (const productDef of CATALOG) {
    const productId = await upsertProduct(productDef.product, productNames[productDef.product] || productDef.product);

    for (const resourceDef of productDef.resources) {
      const resourceId = await upsertResource(productId, resourceDef.name, resourceDef.name);

      for (const actionText of resourceDef.permissions) {
        for (const actionCode of expandActions(actionText)) {
          const normalizedAction = actionCode.includes('.') ? actionCode.split('.').pop() : actionCode;
          const actionId = await upsertAction(normalizedAction);
          const permissionKey = `${productDef.product}.${resourceDef.name}.${normalizedAction}`;
          await upsertPermission(productId, resourceId, actionId, permissionKey);
          count += 1;
        }
      }
    }
  }

  logger.info('Permission catalog seeded', { permissionsProcessed: count });
}
