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
};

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

export function canAccessCybersioRoute(path, sessionUser, roles, opts = {}) {
  const { hasAiSoc = true, hasSiemLicense = false } = opts;
  const userPermissions = getEffectivePermissions(sessionUser);
  const item = menuItems.find((m) => m.href === path);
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
  const userPermissions = getEffectivePermissions(sessionUser);
  const { hasAiSoc = true, hasSiemLicense = false } = opts;

  for (const item of menuItems) {
    // nested groups (e.g. AutoDiscovery) have childList and no landing href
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
  { hasAiSoc, hasSiemLicense, aiSocOnlyMode },
) {
  let nav = filterNavigation(menuItems, roles, userPermissions);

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
  canDeleteAssets,
  canDeleteReportHistory,
  canExportReportHistory,
  canExportAuditLogs,
  canExportRuleAlerts,
  canGenerateReports,
  canCreateScheduledReports,
  canDeleteScheduledReports,
  canManageScheduledReports,
  canToggleScheduledReports,
  canUpdateScheduledReports,
  canSendNotifications,
  canUpdateAssets,
  legacyReportAdminAccess,
  usesV2CybersioRbac,
} from './cybersioActionAccess';
