import TbSoarDashboard from './modules/TbSoarDashboard';
import TbSiemDashboard from './modules/TbSiemDashboard';
import TbUebaDashboard from './modules/TbUebaDashboard';
import TbIamDashboard from './modules/TbIamDashboard';
import TbPamDashboard from './modules/TbPamDashboard';
import TbNacDashboard from './modules/TbNacDashboard';
import TbVaDashboard from './modules/TbVaDashboard';
import TbPatchManagerDashboard from './modules/TbPatchManagerDashboard';
import { getEffectivePermissions, hasProductPermission } from '@tb/cybersio-platform-shared';

/** Aligns with shared-lib Header.jsx categoryOptions */
export const CATEGORY_LABELS = {
  Threat: 'Threat Management',
  Identity: 'Identity Management',
  Risk: 'Risk Management',
};

export const CATEGORY_ORDER = ['Threat', 'Identity', 'Risk'];

/** Dashboard module id → RBAC product key (role.role.product[].value). */
export const DASHBOARD_MODULE_PRODUCT = {
  siem: 'tbsiem',
  ueba: 'tbueba',
  soar: 'tbsoar',
  nac: 'tbnac',
  iam: 'tbiam',
  pam: 'tbpam',
  va: 'tbva',
  patchmanager: 'tbpatchmanager',
};

const PRODUCT_KEY_ALIASES = {
  tbsyslog: 'tbsiem',
  tbpatch: 'tbpatchmanager',
  tbpatchmanager: 'tbpatchmanager',
};

/** Module ids that accept multiple RBAC product keys (same dashboard). */
const DASHBOARD_MODULE_ACCEPTED_KEYS = {
  siem: ['tbsiem', 'tbsyslog'],
  patchmanager: ['tbpatchmanager', 'tbpatch'],
  va: ['tbva'],
};

function normalizeProductKey(raw) {
  if (raw == null || typeof raw === 'object') return null;
  const value = String(raw).trim().toLowerCase();
  if (!value || value === '[object object]') return null;
  return PRODUCT_KEY_ALIASES[value] ?? value;
}

const KNOWN_PRODUCT_KEYS = new Set(Object.values(DASHBOARD_MODULE_PRODUCT));

function addProductKey(keys, raw) {
  if (raw == null) return;
  if (Array.isArray(raw)) {
    raw.forEach((item) => addProductKey(keys, item));
    return;
  }
  if (typeof raw === 'object') {
    addProductKey(keys, raw.value ?? raw.label ?? raw.permission_name ?? raw.name);
    return;
  }
  const trimmed = String(raw).trim();
  if (!trimmed) return;
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        addProductKey(keys, parsed);
        return;
      }
    } catch {
      /* plain product string */
    }
  }
  const direct = normalizeProductKey(trimmed);
  if (direct && KNOWN_PRODUCT_KEYS.has(direct)) {
    keys.add(direct);
    return;
  }
  // catalog permission tbiam.user → product tbiam
  const prefix = normalizeProductKey(trimmed.split('.')[0]);
  if (prefix && KNOWN_PRODUCT_KEYS.has(prefix)) keys.add(prefix);
}

/**
 * Product keys from userProfile.role_assignments (same source as Header category nav).
 * @param {object|null|undefined} userProfile
 * @returns {Set<string>}
 */
function readStoredCatalogProfile() {
  try {
    const raw = localStorage.getItem('user_profile');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function collectFromSource(keys, src) {
  if (!src || typeof src !== 'object') return;
  if (Array.isArray(src)) {
    src.forEach((item) => collectFromSource(keys, item));
    return;
  }
  addProductKey(keys, src.products);
  addProductKey(keys, src.role?.product);
  (src.role_assignments || []).forEach((assignment) => {
    addProductKey(keys, assignment?.role?.product);
    addProductKey(keys, assignment?.catalog_permissions);
  });
  addProductKey(keys, src.catalog_permissions);
  addProductKey(keys, src.permissions);
  addProductKey(keys, src.rbac_permissions);
  addProductKey(keys, src.effectivePermissions);
  addProductKey(keys, src.effective_permissions);
  if (src.rbacCatalogExternalUserProfile) {
    collectFromSource(keys, src.rbacCatalogExternalUserProfile);
  }
}

export function collectUserProductKeys(userProfile, sessionUser) {
  const keys = new Set();
  [userProfile, sessionUser, readStoredCatalogProfile()].forEach((src) =>
    collectFromSource(keys, src),
  );
  return keys;
}

function hasWildcardPermission(sessionUser) {
  const lists = [
    sessionUser?.permissions,
    sessionUser?.effectivePermissions,
    sessionUser?.effective_permissions,
  ];
  return lists.some((list) => Array.isArray(list) && list.includes('*'));
}

function moduleVisibleForUser(id, allowedProductKeys, userPermissions, sessionUser) {
  if (hasWildcardPermission(sessionUser)) return true;
  const productKey = DASHBOARD_MODULE_PRODUCT[id];
  if (!productKey) return false;
  const acceptedKeys = DASHBOARD_MODULE_ACCEPTED_KEYS[id] ?? [productKey];
  if (acceptedKeys.some((key) => allowedProductKeys.has(key))) return true;
  return acceptedKeys.some((key) => hasProductPermission(userPermissions, key));
}

/**
 * @param {object|null|undefined} userProfile
 * @param {object|null|undefined} [sessionUser] — v2 effectivePermissions (e.g. tbsiem.*)
 * @returns {Record<string, Array<{ id: string, Component: import('react').ComponentType }>>}
 */
export function filterDashboardModulesByUserProfile(userProfile, sessionUser) {
  const allowed = collectUserProductKeys(userProfile, sessionUser);
  const userPermissions = getEffectivePermissions(sessionUser);
  const filtered = {};

  CATEGORY_ORDER.forEach((category) => {
    const modules = DASHBOARD_MODULES_BY_CATEGORY[category] ?? [];

    const visible = modules.filter(({ id }) =>
      moduleVisibleForUser(id, allowed, userPermissions, sessionUser),
    );

    if (visible.length > 0) {
      filtered[category] = visible;
    }
  });

  return filtered;
}

export const DASHBOARD_MODULES_BY_CATEGORY = {
  Threat: [
    { id: 'siem', Component: TbSiemDashboard },
    { id: 'ueba', Component: TbUebaDashboard },
    { id: 'soar', Component: TbSoarDashboard },
  ],
  Identity: [
    { id: 'nac', Component: TbNacDashboard },
    { id: 'iam', Component: TbIamDashboard },
    { id: 'pam', Component: TbPamDashboard },
  ],
  Risk: [
    { id: 'va', Component: TbVaDashboard },
    { id: 'patchmanager', Component: TbPatchManagerDashboard },
  ],
};
