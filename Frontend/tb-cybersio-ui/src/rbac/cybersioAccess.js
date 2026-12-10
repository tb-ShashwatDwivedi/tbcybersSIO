import {
  canAccessNavItem,
  filterNavigation,
  getEffectivePermissions,
  hasAnyCybersioPermission,
  hasAnyPermission,
  mergeSessionRoleNames,
} from '@tb/cybersio-platform-shared';
import { menuItems } from '../components/menuItems';

export const CYBERSIO_ROUTE_PERMISSIONS = {
  '/cybersio': ['cybersio.dashboard.read'],
  '/cybersio/ai-soc': ['cybersio.ai_soc.read'],
  '/cybersio/ai-soc/v2': ['cybersio.ai_soc.read'],
  '/cybersio/auditlogs': ['cybersio.audit_log.read'],
  '/cybersio/reports': ['cybersio.report.read'],
  '/cybersio/reports/scheduled': ['cybersio.schedule_report.read'],
  '/cybersio/reports/history': ['cybersio.report_history.read'],
  '/cybersio/notifications': ['cybersio.notification.read'],
  '/cybersio/assets': ['cybersio.asset.read'],
  '/cybersio/autodiscovery': ['cybersio.node_discovery.start'],
  '/cybersio/autodiscovery/credentials': ['cybersio.discovery_creds.read'],
  '/cybersio/autodiscovery/jobs': ['cybersio.discovery_jobs.read'],
  '/cybersio/autodiscovery/assets': ['cybersio.discovered_assets.read'],
};

function findNavItemByPath(path) {
  for (const item of menuItems) {
    if (item.href === path) return item;
    if (Array.isArray(item.childList)) {
      const child = item.childList.find((c) => c.href === path);
      if (child) return child;
    }
  }
  return null;
}

/** Legacy autodiscovery routes still gate on Assets catalog product + roles. */
function legacyAutodiscoveryRoutePath(path) {
  if (String(path || '').startsWith('/cybersio/autodiscovery')) {
    return '/cybersio/assets';
  }
  return path;
}

const REPORT_NAV_PERMISSIONS = [
  'cybersio.report.read',
  'cybersio.schedule_report.read',
  'cybersio.report_history.read',
];

export function getEffectiveRoles(userProfile, user_info, user) {
  return mergeSessionRoleNames(user, user_info, userProfile);
}

/** Legacy CyberSIO platform admin: super_admin role and no v2 effectivePermissions. */
export function isLegacyCybersioSuperAdmin(sessionUser, roles) {
  if (getEffectivePermissions(sessionUser).length > 0) return false;
  return roles.some(
    (r) => String(r).toLowerCase().replace(/-/g, '_') === 'super_admin',
  );
}

export function canAccessReportNav(userPermissions, hasSiemLicense) {
  return hasSiemLicense || hasAnyPermission(userPermissions, REPORT_NAV_PERMISSIONS);
}

function addAssignedProduct(keys, raw) {
  if (raw == null) return;
  if (Array.isArray(raw)) {
    raw.forEach((item) => addAssignedProduct(keys, item));
    return;
  }
  if (typeof raw === 'object') {
    addAssignedProduct(keys, raw.value ?? raw.label ?? raw.name);
    return;
  }
  const value = String(raw).trim().toLowerCase();
  if (value) keys.add(value);
}

/** Products on the catalog profile. Legacy sidebar uses this and skips permission checks. */
export function collectAssignedProducts(userProfile, sessionUser) {
  const keys = new Set();
  const sources = [userProfile, sessionUser];
  try {
    const raw = localStorage.getItem('user_profile');
    if (raw) sources.push(JSON.parse(raw));
  } catch {
    /* ignore */
  }
  sources.forEach((src) => {
    if (!src || typeof src !== 'object') return;
    addAssignedProduct(keys, src.products);
    (src.role_assignments || []).forEach((assignment) => {
      addAssignedProduct(keys, assignment?.role?.product);
    });
  });
  return keys;
}

/** null = any assigned product. Platform Administration stays role-gated. */
const LEGACY_MENU_PRODUCTS = {
  '/cybersio': null,
  '/cybersio/ai-soc': ['ai soc', 'aisoc', 'astra ai'],
  '/cybersio/ai-soc/v2': ['ai soc', 'aisoc', 'astra ai'],
  '/cybersio/auditlogs': ['cybersio'],
  '/cybersio/reports': ['cybersio', 'tbsiem', 'tbsyslog'],
  '/cybersio/reports/scheduled': ['cybersio', 'tbsiem', 'tbsyslog'],
  '/cybersio/reports/history': ['cybersio', 'tbsiem', 'tbsyslog'],
  '/cybersio/notifications': ['cybersio'],
  '/cybersio/assets': ['cybersio', 'tbsiem', 'tbsyslog'],
};

export function legacyProductAllowsMenu(href, productKeys) {
  if (href === '/cybersio/platformAdministration') return false;
  const needed = LEGACY_MENU_PRODUCTS[href];
  if (needed == null && !(href in LEGACY_MENU_PRODUCTS)) {
    return productKeys.size > 0;
  }
  if (needed == null) return productKeys.size > 0;
  return needed.some((key) => productKeys.has(key));
}

/** Legacy: catalog products and/or session roles (local login often has roles only). */
function legacyCanAccessMenuItem(item, productKeys, roles, sessionUser) {
  if (item.href === '/cybersio/platformAdministration') return false;
  if (legacyProductAllowsMenu(item.href, productKeys)) return true;
  return canAccessNavItem(item, roles, getEffectivePermissions(sessionUser));
}

export function canAccessCybersioRoute(path, sessionUser, roles, opts = {}) {
  const { hasAiSoc = true, hasSiemLicense = false, useLegacyRBAC = false, userProfile } = opts;
  if (useLegacyRBAC) {
    if ((path === '/cybersio/ai-soc' || path === '/cybersio/ai-soc/v2') && !hasAiSoc) {
      return false;
    }
    const products = collectAssignedProducts(userProfile, sessionUser);
    const legacyPath = legacyAutodiscoveryRoutePath(path);
    const item =
      menuItems.find((m) => m.href === legacyPath) || findNavItemByPath(legacyPath);
    if (item) {
      return legacyCanAccessMenuItem(item, products, roles, sessionUser);
    }
    return legacyProductAllowsMenu(legacyPath, products);
  }
  const userPermissions = getEffectivePermissions(sessionUser);
  const item = findNavItemByPath(path) || menuItems.find((m) => m.href === path);
  if (!item) return true;
  if ((path === '/cybersio/ai-soc' || path === '/cybersio/ai-soc/v2') && !hasAiSoc) {
    return false;
  }
  if (item.requiresSiemLicense && !canAccessReportNav(userPermissions, hasSiemLicense)) {
    return false;
  }
  if (path === '/cybersio/platformAdministration') {
    return isLegacyCybersioSuperAdmin(sessionUser, roles);
  }
  return canAccessNavItem(item, roles, userPermissions);
}

export function getFirstAllowedCybersioPath(sessionUser, roles, opts = {}) {
  const { hasAiSoc = true, hasSiemLicense = false, useLegacyRBAC = false, userProfile } = opts;
  if (useLegacyRBAC) {
    const products = collectAssignedProducts(userProfile, sessionUser);
    for (const item of menuItems) {
      if (Array.isArray(item.childList) && item.childList.length) {
        for (const child of item.childList) {
          if (
            (child.href === '/cybersio/ai-soc' || child.href === '/cybersio/ai-soc/v2') &&
            !hasAiSoc
          ) {
            continue;
          }
          if (legacyCanAccessMenuItem(child, products, roles, sessionUser)) {
            return child.href;
          }
        }
        continue;
      }
      if (
        (item.href === '/cybersio/ai-soc' || item.href === '/cybersio/ai-soc/v2') &&
        !hasAiSoc
      ) {
        continue;
      }
      if (legacyCanAccessMenuItem(item, products, roles, sessionUser)) return item.href;
    }
    return '/cybersio';
  }
  const userPermissions = getEffectivePermissions(sessionUser);

  for (const item of menuItems) {
    if (Array.isArray(item.childList) && item.childList.length) {
      for (const child of item.childList) {
        if (
          (child.href === '/cybersio/ai-soc' || child.href === '/cybersio/ai-soc/v2') &&
          !hasAiSoc
        ) {
          continue;
        }
        if (canAccessNavItem(child, roles, userPermissions)) {
          return child.href;
        }
      }
      continue;
    }
    if (!item.href) continue;
    if (
      (item.href === '/cybersio/ai-soc' || item.href === '/cybersio/ai-soc/v2') &&
      !hasAiSoc
    ) {
      continue;
    }
    if (item.requiresSiemLicense && !canAccessReportNav(userPermissions, hasSiemLicense)) {
      continue;
    }
    if (item.href === '/cybersio/platformAdministration') {
      if (!isLegacyCybersioSuperAdmin(sessionUser, roles)) continue;
      return item.href;
    }
    if (canAccessNavItem(item, roles, userPermissions)) {
      return item.href;
    }
  }
  return '/cybersio';
}

export function navigationForCybersioUser(
  sessionUser,
  roles,
  userPermissions,
  { hasAiSoc, hasSiemLicense, aiSocOnlyMode, useLegacyRBAC = false, userProfile },
) {
  const legacyProducts = collectAssignedProducts(userProfile, sessionUser);
  let nav = useLegacyRBAC
    ? menuItems.filter((item) =>
        legacyCanAccessMenuItem(item, legacyProducts, roles, sessionUser),
      )
    : filterNavigation(menuItems, roles, userPermissions);

  nav = nav.filter((item) => {
    if (item.href === '/cybersio/platformAdministration') {
      return isLegacyCybersioSuperAdmin(sessionUser, roles);
    }
    if (item.href === '/cybersio/ai-soc' || item.href === '/cybersio/ai-soc/v2') {
      return hasAiSoc;
    }
    if (item.requiresSiemLicense && !canAccessReportNav(userPermissions, hasSiemLicense)) {
      return false;
    }
    return true;
  });

  if (aiSocOnlyMode) {
    nav = nav.filter(
      (item) => item.href === '/cybersio/ai-soc' || item.href === '/cybersio/ai-soc/v2',
    );
  }

  return nav;
}

export function hasPlatformAdminAccess(sessionUser, roles) {
  return isLegacyCybersioSuperAdmin(sessionUser, roles);
}

export { hasAnyCybersioPermission };

export {
  canBulkImportAssets,
  canConfigureNotifications,
  canCreateAssets,
  canCreateDiscoveryCreds,
  canDeleteAssets,
  canDeleteDiscoveryCreds,
  canDeleteDiscoveryJobs,
  canDeleteReportHistory,
  canExportReportHistory,
  canExportAuditLogs,
  canExportRuleAlerts,
  canGenerateReports,
  canCreateScheduledReports,
  canDeleteScheduledReports,
  canManageScheduledReports,
  canToggleScheduledReports,
  canToggleDiscoveryJobStatus,
  canUpdateScheduledReports,
  canSendNotifications,
  canUpdateAssets,
  canUpdateDiscoveryCreds,
  canReadDiscoveryCreds,
  canReadDiscoveryJobs,
  canStartNodeDiscovery,
  legacyReportAdminAccess,
  usesV2CybersioRbac,
} from './cybersioActionAccess';
