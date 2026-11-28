/** One RBAC key stands in for every enabled tbpam.* permission and for core ADMINISTER. */
export const TBPAM_ADMINISTER_KEY = 'tbpam.administer';
export const TBPAM_ASSETS_CREATE_KEY = 'tbpam.assets.create';

/** Only these Guacamole system permissions are mirrored. */
export const GUACAMOLE_SYSTEM_VALUES = ['ADMINISTER', 'CREATE_CONNECTION', 'CREATE_CONNECTION_GROUP'];

/** Add every enabled tbpam.* key when administer is held. Other products stay out. */
export function expandTbpamAdminister(effectiveKeys, enabledTbpamKeys = []) {
  const have = new Set(effectiveKeys || []);
  if (!have.has(TBPAM_ADMINISTER_KEY)) return [...have];
  for (const key of enabledTbpamKeys || []) {
    if (typeof key === 'string' && key.startsWith('tbpam.')) have.add(key);
  }
  return [...have];
}

/**
 * Role save: administer replaces every other tbpam.* id.
 * Permissions from another product on the same list are kept.
 */
export function collapseAdministerPermissionIds(ids, rows) {
  const list = Array.isArray(ids) ? ids : [];
  const known = new Map((rows || []).map((row) => [String(row.id), row.permission_key]));
  const hasAdminister = [...known.values()].includes(TBPAM_ADMINISTER_KEY);
  if (!hasAdminister) return list;
  return list.filter((id) => {
    const key = known.get(String(id));
    if (!key) return true;
    return key === TBPAM_ADMINISTER_KEY || !key.startsWith('tbpam.');
  });
}

/** Guacamole system permissions implied by effective RBAC keys. Administer replaces the rest. */
export function guacamoleSystemGrants(effectiveKeys) {
  const keys = new Set(effectiveKeys || []);
  if (keys.has(TBPAM_ADMINISTER_KEY) || keys.has('tbpam.tbpamcore.administer')) return ['ADMINISTER'];
  if (keys.has(TBPAM_ASSETS_CREATE_KEY)) return ['CREATE_CONNECTION', 'CREATE_CONNECTION_GROUP'];
  return [];
}

/** Patch only administer and create-connection. Object grants are never included. */
export function guacamoleSystemPatch(current, desired) {
  const cur = new Set(current || []);
  const next = new Set(desired || []);
  const ops = [];
  for (const value of GUACAMOLE_SYSTEM_VALUES) {
    if (cur.has(value) && !next.has(value)) {
      ops.push({ op: 'remove', path: '/systemPermissions', value });
    } else if (!cur.has(value) && next.has(value)) {
      ops.push({ op: 'add', path: '/systemPermissions', value });
    }
  }
  return ops;
}
