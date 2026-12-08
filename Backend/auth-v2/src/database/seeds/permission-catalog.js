import { query } from '../pool.js';
import { env } from '../../config/env.js';
import { logger } from '../../logger/logger.js';
import { CYBERSIO_PRODUCT_CODE } from '../../config/constants.js';
import { parsePermissionKey } from '../../lib/permission-key.js';

export { parsePermissionKey } from '../../lib/permission-key.js';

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
  /* Intent: tbSOAR keys live in tbsoar-backend permissions.json — upserted via POST /permissions/seed `body.permissions`. */
  /* Intent: tbPAM catalog seed disabled — re-enable when IAM should own tbpam.* permissions.
  {
    product: 'tbpam',
    resources: [
      { name: 'system', permissions: ['Administer', 'Audit'] },
      { name: 'workbench', permissions: ['Connect'] },
      { name: 'effective_permissions', permissions: ['Read'] },
      {
        name: 'guacamole',
        permissions: [
          'Create User',
          'Create User Group',
          'Create Connection',
          'Create Connection Group',
          'Create Sharing Profile',
        ],
      },
      {
        name: 'dashboard',
        permissions: ['Read', 'Read KPIs', 'Read Charts', 'Read Login Attempts', 'Read Connection Trends'],
      },
      { name: 'users', permissions: ['CRUD'] },
      {
        name: 'user_groups',
        permissions: ['CRUD', 'Assign Members', 'Assign Permissions'],
      },
      { name: 'assets', permissions: ['CRUD'] },
      { name: 'asset_permissions', permissions: ['Read', 'Update', 'Update Groups'] },
      { name: 'asset_settings', permissions: ['Read', 'Configure'] },
      { name: 'accounts', permissions: ['CRUD'] },
      {
        name: 'account_discovery',
        permissions: ['Read', 'Run', 'Stream', 'Read History'],
      },
      { name: 'discovered_accounts', permissions: ['Read', 'Delete'] },
      { name: 'workflow_policies', permissions: ['Read'] },
      {
        name: 'asset_requests',
        permissions: ['Read All', 'Approve', 'Delete', 'Read Logs'],
      },
      { name: 'workbench_assets', permissions: ['Read', 'Connect'] },
      { name: 'request_access', permissions: ['Read', 'Create'] },
      { name: 'my_asset_requests', permissions: ['Read'] },
      { name: 'command_request', permissions: ['Read', 'Create'] },
      { name: 'command_asset_requests', permissions: ['Read', 'Update', 'Delete'] },
      {
        name: 'vault_dashboard',
        permissions: ['Read', 'Read Health', 'Read HA'],
      },
      { name: 'secret_engines', permissions: ['Read', 'Create', 'Delete'] },
      { name: 'vault_secrets', permissions: ['CRUD'] },
      {
        name: 'vault_authentication',
        permissions: ['Read', 'Enable', 'Disable', 'Tune'],
      },
      { name: 'vault_acl_policies', permissions: ['CRUD'] },
      { name: 'command_acl', permissions: ['Read', 'Read Dashboard'] },
      { name: 'command_groups', permissions: ['CRUD'] },
      { name: 'command_acl_policies', permissions: ['CRUD'] },
      { name: 'command_request_logs', permissions: ['Read', 'Approve'] },
      {
        name: 'active_connections',
        permissions: ['Read', 'Kill Session', 'Read Monitoring Key'],
      },
      { name: 'history_connections', permissions: ['Read', 'Export'] },
      { name: 'session_audit', permissions: ['Read'] },
      { name: 'login_logs', permissions: ['Read'] },
      { name: 'operation_logs', permissions: ['Read'] },
      { name: 'password_update_logs', permissions: ['Read'] },
      { name: 'ip_reputation', permissions: ['CRUD'] },
      { name: 'threat_logs', permissions: ['Read', 'Export'] },
      { name: 'audit_logs', permissions: ['Read', 'Export'] },
      { name: 'command_monitoring', permissions: ['Read', 'Export', 'Sync'] },
      { name: 'file_transfer_logs', permissions: ['Read', 'Export'] },
      { name: 'user_activity', permissions: ['Read'] },
      {
        name: 'script_manager',
        permissions: [
          'CRUD',
          'Execute',
          'Read History',
          'Read Dashboard',
        ],
      },
      { name: 'reports', permissions: ['Read', 'Generate', 'Read History'] },
      { name: 'report_schedules', permissions: ['CRUD', 'Toggle'] },
      {
        name: 'scanner_integration',
        permissions: ['CRUD', 'Health Check'],
      },
      { name: 'file_review', permissions: ['Read', 'Review', 'Export'] },
      { name: 'file_activity_log', permissions: ['Read', 'Export'] },
      {
        name: 'direct_access_linux',
        permissions: ['Read', 'Run Collection', 'Collect Target'],
      },
      {
        name: 'direct_access_windows',
        permissions: ['Read', 'Run Collection', 'Collect Target'],
      },
      {
        name: 'direct_access',
        permissions: [
          'Read Events',
          'Read Event Detail',
          'Read Config',
          'Update Finding',
          'Reprocess Correlation',
        ],
      },
      { name: 'syslog_configuration', permissions: ['Read', 'Configure', 'Delete'] },
      { name: 'email', permissions: ['Read', 'Configure'] },
      { name: 'notification_rules', permissions: ['CRUD'] },
      { name: 'domain', permissions: ['CRUD'] },
      { name: 'anomalies_overview', permissions: ['Read'] },
      { name: 'anomaly_triage', permissions: ['Read', 'Export', 'Evaluate'] },
      {
        name: 'anomaly_detail',
        permissions: ['Read', 'Update', 'Execute Action'],
      },
      {
        name: 'anomaly_sessions',
        permissions: ['Read', 'Kill Session', 'Reconnect'],
      },
      {
        name: 'privileged_users',
        permissions: ['Read', 'Update', 'Update Status'],
      },
      {
        name: 'anomaly_configuration',
        permissions: ['Read', 'Update', 'Reset'],
      },
    ],
  },
  */
  // Intent: align with Frontend tbNAC NAC_PERMISSION keys (tbnac.{resource}.{action}).
  {
    product: 'tbnac',
    resources: [
      { name: 'dashboard', permissions: ['Read'] },
      { name: 'system', permissions: ['Read', 'Administer'] },
      { name: 'notification', permissions: ['Read', 'Update'] },
      { name: 'notification_rule', permissions: ['CRUD'] },
      {
        name: 'node',
        permissions: ['CRUD', 'Download', 'Assign', 'Scan'],
      },
      {
        name: 'switch',
        permissions: [
          'CRUD',
          'Download',
          'Import',
          'Reevaluate',
          'Restart',
          'Disconnect',
          'Test',
        ],
      },
      { name: 'switch_group', permissions: ['CRUD', 'Download'] },
      { name: 'switch_template', permissions: ['CRUD', 'Download'] },
      { name: 'switch_filter', permissions: ['CRUD'] },
      { name: 'realm', permissions: ['CRUD', 'Download'] },
      { name: 'eap_profile', permissions: ['CRUD', 'Download'] },
      { name: 'ssl_certificate', permissions: ['CRUD', 'Download'] },
      { name: 'tls_profile', permissions: ['CRUD', 'Download'] },
      {
        name: 'active_directory',
        permissions: ['CRUD', 'Download', 'Start', 'Stop', 'Restart', 'Test'],
      },
      { name: 'service', permissions: ['Read', 'Restart', 'Stop'] },
      { name: 'role', permissions: ['CRUD', 'Download'] },
      { name: 'user', permissions: ['CRUD', 'Download'] },
      {
        name: 'external_authentication_source',
        permissions: ['CRUD', 'Download'],
      },
      {
        name: 'internal_authentication_source',
        permissions: ['CRUD', 'Download'],
      },
      { name: 'connection_profile', permissions: ['CRUD', 'Download'] },
      { name: 'software', permissions: ['CRUD', 'Download'] },
      { name: 'system_info', permissions: ['CRUD', 'Download'] },
      { name: 'agent_config', permissions: ['Read', 'Deploy'] },
      {
        name: 'agent_deployment',
        permissions: ['Read', 'Retry', 'Delete', 'Download'],
      },
      {
        name: 'agent_password',
        permissions: ['Read', 'Update', 'Change', 'Generate'],
      },
      { name: 'temporal_agent', permissions: ['Read', 'Build'] },
      {
        name: 'security_event',
        permissions: ['CRUD', 'Clone', 'Release', 'Trigger'],
      },
      {
        name: 'syslog_forwarding',
        permissions: ['CRUD', 'Download', 'Restart', 'Stop'],
      },
      { name: 'event_logger', permissions: ['CRUD', 'Download'] },
      { name: 'network', permissions: ['CRUD'] },
      { name: 'main_config', permissions: ['Read', 'Update', 'Test'] },
      { name: 'radius_audit', permissions: ['Read', 'Download', 'Delete'] },
      { name: 'tacacs', permissions: ['CRUD', 'Download'] },
      { name: 'tacacs_command', permissions: ['CRUD', 'Download'] },
      { name: 'tacacs_vendors', permissions: ['CRUD', 'Download'] },
      { name: 'tacacs_auth', permissions: ['Read', 'Download'] },
      { name: 'tacacs_authorization', permissions: ['Read', 'Download'] },
      { name: 'tacacs_accounting', permissions: ['Read', 'Download'] },
      { name: 'report', permissions: ['Read', 'Update', 'Delete', 'Download'] },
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
      { name: 'node_discovery', permissions: ['start'] },
      { name: "discovery_creds" , permissions : ["CRUD"]},
      { name: "discovery_jobs" , permissions : ['Read', 'Delete' , 'Toggle status']},
      { name: "discovered_assets" , permissions : ['Read', 'sync']},
      { name: 'integration', permissions: ['CRUD'] },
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

async function upsertPermission(
  productId,
  resourceId,
  actionId,
  permissionKey,
  description = permissionKey,
  isEnabled = true
) {
  // Intent: conflict on (product, resource, action) too — permission_key-only ON CONFLICT missed legacy rows.
  const enabled = isEnabled !== false;
  await query(
    `INSERT INTO ${SCHEMA}.permissions (product_id, resource_id, action_id, permission_key, description, is_enabled)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (product_id, resource_id, action_id)
     DO UPDATE SET
       permission_key = EXCLUDED.permission_key,
       description = EXCLUDED.description,
       is_enabled = EXCLUDED.is_enabled,
       updated_at = now()`,
    [productId, resourceId, actionId, permissionKey, description, enabled],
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

/** True when every key exists enabled and no extra tbsoar.* rows (skip purge/re-upsert). */
export async function catalogMatchesPermissionKeys(permissionKeys) {
  const expected = [...new Set(permissionKeys.map((k) => String(k).trim().toLowerCase()).filter(Boolean))];
  if (!expected.length) return false;

  const found = await query(
    `SELECT permission_key FROM ${SCHEMA}.permissions
     WHERE permission_key = ANY($1::text[]) AND is_enabled = true`,
    [expected]
  );
  if (found.rows.length !== expected.length) return false;

  if (expected.every((k) => k.startsWith('tbsoar.'))) {
    const extra = await query(
      `SELECT COUNT(*)::int AS n FROM ${SCHEMA}.permissions
       WHERE permission_key LIKE 'tbsoar.%'
         AND is_enabled = true
         AND NOT (permission_key = ANY($1::text[]))`,
      [expected]
    );
    if (extra.rows[0].n !== 0) return false;
  }

  return true;
}

/** Remove IAM-seeded tbsoar catalog; products row kept for licensing. */
export async function purgeTbsoarCatalogPermissions() {
  const legacy = await query(
    `SELECT id FROM ${SCHEMA}.permissions WHERE permission_key LIKE 'tbsoar.%'`
  );
  if (legacy.rows.length === 0) {
    const product = await query(`SELECT id FROM ${SCHEMA}.products WHERE code = 'tbsoar'`);
    if (product.rows[0]) {
      await query(`DELETE FROM ${SCHEMA}.resources WHERE product_id = $1`, [product.rows[0].id], { isWrite: true });
    }
    return { removed: 0 };
  }

  const ids = legacy.rows.map((r) => r.id);
  await query(
    `DELETE FROM ${SCHEMA}.role_permissions WHERE permission_id = ANY($1::uuid[])`,
    [ids],
    { isWrite: true }
  );
  await query(
    `DELETE FROM ${SCHEMA}.api_route_permissions WHERE permission_id = ANY($1::uuid[])`,
    [ids],
    { isWrite: true }
  );
  await query(
    `DELETE FROM ${SCHEMA}.permissions WHERE permission_key LIKE 'tbsoar.%'`,
    [],
    { isWrite: true }
  );

  const product = await query(`SELECT id FROM ${SCHEMA}.products WHERE code = 'tbsoar'`);
  if (product.rows[0]) {
    await query(`DELETE FROM ${SCHEMA}.resources WHERE product_id = $1`, [product.rows[0].id], { isWrite: true });
  }

  logger.info('Removed tbsoar catalog permissions', { count: ids.length });
  return { removed: ids.length };
}

const CATALOG_PRODUCT_NAMES = {
  tbsiem: 'tbSIEM',
  tbsoar: 'tbSOAR',
  tbnac: 'tbNAC',
  cybersio: 'CyberSIO',
};

/** Idempotent upsert one catalog row from a permission_key (tbSOAR permissions.json, etc.). */
export async function upsertCatalogPermissionByKey(
  permissionKey,
  description,
  { resourceName, productName, isEnabled } = {}
) {
  const parsed = parsePermissionKey(permissionKey);
  const productId = await upsertProduct(
    parsed.productCode,
    productName || CATALOG_PRODUCT_NAMES[parsed.productCode] || parsed.productCode
  );
  const resName = resourceName || parsed.resourceCode;
  const resourceId = await upsertResource(productId, parsed.resourceCode, resName);
  const actionId = await upsertAction(parsed.actionCode);
  const desc = description != null && String(description).trim() !== ''
    ? String(description).trim()
    : parsed.permissionKey;
  await upsertPermission(
    productId,
    resourceId,
    actionId,
    parsed.permissionKey,
    desc,
    isEnabled
  );
  return parsed.permissionKey;
}

/** Intent: post-seed DB row counts so seed API/logs prove catalog landed in permissions table. */
export async function countCatalogPermissionsByProduct(codes) {
  const res = await query(
    `SELECT pr.code, COUNT(p.id)::int AS count
     FROM ${SCHEMA}.permissions p
     INNER JOIN ${SCHEMA}.products pr ON pr.id = p.product_id
     WHERE pr.code = ANY($1::text[])
     GROUP BY pr.code`,
    [codes]
  );
  const counts = Object.fromEntries(codes.map((code) => [code, 0]));
  for (const row of res.rows) {
    counts[row.code] = row.count;
  }
  return counts;
}

export async function seedPermissions() {
  let count = 0;

  for (const productDef of CATALOG) {
    const productId = await upsertProduct(
      productDef.product,
      CATALOG_PRODUCT_NAMES[productDef.product] || productDef.product
    );

    for (const resourceDef of productDef.resources) {
      const resourceId = await upsertResource(productId, resourceDef.name, resourceDef.name);
      const seededActions = new Set();

      for (const actionText of resourceDef.permissions) {
        for (const actionCode of expandActions(actionText)) {
          const normalizedAction = actionCode.includes('.') ? actionCode.split('.').pop() : actionCode;
          if (seededActions.has(normalizedAction)) continue;
          seededActions.add(normalizedAction);

          const actionId = await upsertAction(normalizedAction);
          const permissionKey = `${productDef.product}.${resourceDef.name}.${normalizedAction}`;
          await upsertPermission(productId, resourceId, actionId, permissionKey);
          count += 1;
        }
      }
    }
  }

  const catalogCountsByProduct = await countCatalogPermissionsByProduct(
    [...new Set([...CATALOG.map((def) => def.product), 'tbsoar'])]
  );

  logger.info('Permission catalog seeded', {
    permissionsProcessed: count,
    catalogCountsByProduct,
  });
  return { permissionsProcessed: count, catalogCountsByProduct };
}
