/**
 * Role assignment: auto-include companion permissions when granting CyberSIO actions.
 * - Non-read cybersio.* → matching cybersio.<resource>.read (same as tb-SIEM CRUD→read).
 * - Discovery deps below come from UI/route audit (NodeDiscovery, Credentials, Jobs, menu).
 */

/** Companions auto-selected when the grant key is chosen (not when only .read is chosen). */
const CYBERSIO_PERMISSION_REQUIRES = {
  "cybersio.node_discovery.start": [
    "cybersio.discovery_creds.read",
    "cybersio.discovery_jobs.read",
    "cybersio.discovered_assets.read",
  ],
  "cybersio.discovered_assets.sync": ["cybersio.discovered_assets.read"],
};

/** @deprecated Use CYBERSIO_PERMISSION_REQUIRES['cybersio.node_discovery.start'] */
export const DISCOVERY_MODULE_REQUIRED_KEYS =
  CYBERSIO_PERMISSION_REQUIRES["cybersio.node_discovery.start"];

/** Role picker: shown only when Node discovery — Start is selected. */
export const NODE_DISCOVERY_START_AUTO_ASSIGN_HINT =
  "Discovery credentials read, Discovery jobs read, and Discovered assets read are assigned automatically with Node discovery — Start (marked Required). They are removed if you uncheck Start.";

/** @deprecated Use NODE_DISCOVERY_START_AUTO_ASSIGN_HINT */
export const CYBERSIO_ROLE_PERMISSION_AUTO_ASSIGN_HINT = NODE_DISCOVERY_START_AUTO_ASSIGN_HINT;

export function impliedReadCompanionKeys(permissionKeys) {
  const out = new Set();
  for (const key of permissionKeys) {
    const m = /^cybersio\.(.+)\.([^.]+)$/.exec(String(key || ""));
    if (!m) continue;
    const [, resource, action] = m;
    if (String(action).toLowerCase() === "read") continue;
    out.add(`cybersio.${resource}.read`);
  }
  return [...out];
}

function impliedGrantCompanionKeys(permissionKeys) {
  const out = new Set();
  for (const key of permissionKeys) {
    const reqs = CYBERSIO_PERMISSION_REQUIRES[String(key || "")];
    if (!reqs?.length) continue;
    for (const companion of reqs) out.add(companion);
  }
  return [...out];
}

/** Grants the user actually chose (drop keys implied by other selected grants). */
export function minimalExplicitGrantKeys(permissionKeys) {
  const keys = [...new Set(permissionKeys.filter(Boolean))];
  return keys.filter((key) => {
    const others = keys.filter((k) => k !== key);
    return !expandRolePermissionKeys(others).includes(key);
  });
}

export function selectedPermissionKeysAfterCheck(checkedKey, selectedKeys) {
  const key = String(checkedKey || "");
  if (!key) return expandRolePermissionKeys(selectedKeys);
  const explicit = minimalExplicitGrantKeys(selectedKeys);
  if (!explicit.includes(key)) explicit.push(key);
  return expandRolePermissionKeys(explicit);
}

export function selectedPermissionKeysAfterUncheck(uncheckedKey, selectedKeys) {
  const key = String(uncheckedKey || "");
  const explicit = minimalExplicitGrantKeys(selectedKeys).filter((k) => k !== key);
  return expandRolePermissionKeys(explicit);
}

export function expandRolePermissionKeys(permissionKeys) {
  const expanded = new Set(permissionKeys.filter(Boolean));
  let changed = true;
  while (changed) {
    changed = false;
    const snapshot = [...expanded];
    for (const readKey of impliedReadCompanionKeys(snapshot)) {
      if (!expanded.has(readKey)) {
        expanded.add(readKey);
        changed = true;
      }
    }
    for (const companion of impliedGrantCompanionKeys(snapshot)) {
      if (!expanded.has(companion)) {
        expanded.add(companion);
        changed = true;
      }
    }
  }
  return [...expanded];
}

export function canUncheckPermissionKey(key, selectedKeys) {
  const keyStr = String(key || "");
  const remaining = selectedKeys.filter((k) => k !== keyStr);
  const expandedFromRemaining = new Set(expandRolePermissionKeys(remaining));
  return !expandedFromRemaining.has(keyStr);
}

export function isPermissionKeyRequired(key, selectedKeys) {
  if (!selectedKeys.includes(key)) return false;
  return !canUncheckPermissionKey(key, selectedKeys);
}

export function expandPermissionIds(selectedIds, catalogPermissions) {
  const byKey = new Map(
    (catalogPermissions || [])
      .filter((p) => p?.permission_key && p?.id)
      .map((p) => [p.permission_key, p.id])
  );
  const selectedKeys = selectedIds
    .map((id) => catalogPermissions.find((p) => p.id === id)?.permission_key)
    .filter(Boolean);
  const expandedKeys = expandRolePermissionKeys(selectedKeys);
  const ids = new Set(selectedIds);
  for (const key of expandedKeys) {
    const id = byKey.get(key);
    if (id) ids.add(id);
  }
  return [...ids];
}