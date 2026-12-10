import {
  getEffectivePermissions,
  hasAnyCybersioPermission,
  hasAnyPermission,
} from '@tb/cybersio-platform-shared';
import { ADMIN_ROLES } from '../pages/reports/helper/reportsConfig';

/** v2 IAM permissions on session — when present, action gates use cybersio.* keys. */
export function usesV2CybersioRbac(sessionUser) {
  return getEffectivePermissions(sessionUser).length > 0;
}

/** Legacy SIEM report schedule/history admin (catalog_permissions / role names). */
export function legacyReportAdminAccess(userProfile, user_info) {
  const roles = userProfile?.catalog_permissions?.map((itm) =>
    itm?.permission_name?.replace('cyb.', ''),
  );
  const userRoles = isNaN(Number(user_info?.roles?.[0])) ? user_info?.roles : roles;
  return Boolean(userRoles?.some((role) => ADMIN_ROLES.includes(role)));
}

export function canExportAuditLogs(sessionUser) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.audit_log.export']);
  }
  return true;
}

export function canGenerateReports(sessionUser, userProfile, user_info) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.report.export']);
  }
  return true;
}

function scheduledReportLegacyMutate(userProfile, user_info) {
  return legacyReportAdminAccess(userProfile, user_info);
}

export function canCreateScheduledReports(sessionUser, userProfile, user_info) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.schedule_report.create']);
  }
  return scheduledReportLegacyMutate(userProfile, user_info);
}

export function canUpdateScheduledReports(sessionUser, userProfile, user_info) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.schedule_report.update']);
  }
  return scheduledReportLegacyMutate(userProfile, user_info);
}

export function canDeleteScheduledReports(sessionUser, userProfile, user_info) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.schedule_report.delete']);
  }
  return scheduledReportLegacyMutate(userProfile, user_info);
}

export function canToggleScheduledReports(sessionUser, userProfile, user_info) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.schedule_report.toggle_status']);
  }
  return scheduledReportLegacyMutate(userProfile, user_info);
}

/** Any schedule mutation (create/update/delete/toggle) — not for per-action UI gates. */
export function canManageScheduledReports(sessionUser, userProfile, user_info) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, [
      'cybersio.schedule_report.create',
      'cybersio.schedule_report.update',
      'cybersio.schedule_report.delete',
      'cybersio.schedule_report.toggle_status',
    ]);
  }
  return scheduledReportLegacyMutate(userProfile, user_info);
}

export function canDeleteReportHistory(sessionUser, userProfile, user_info) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.report_history.delete']);
  }
  return legacyReportAdminAccess(userProfile, user_info);
}

export function canExportReportHistory(sessionUser) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.report_history.export']);
  }
  return true;
}

export function canConfigureNotifications(sessionUser) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.notification.configure']);
  }
  return true;
}

export function canSendNotifications(sessionUser) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, [
      'cybersio.notification.send',
      'cybersio.notification.configure',
    ]);
  }
  return true;
}

export function canCreateAssets(sessionUser) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.asset.create']);
  }
  return true;
}

export function canUpdateAssets(sessionUser) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.asset.update']);
  }
  return true;
}

export function canDeleteAssets(sessionUser) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.asset.delete']);
  }
  return true;
}

/** Bulk CSV import = create. */
export function canBulkImportAssets(sessionUser) {
  return canCreateAssets(sessionUser);
}

export function canReadDiscoveryCreds(sessionUser) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.discovery_creds.read']);
  }
  return true;
}

export function canCreateDiscoveryCreds(sessionUser) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.discovery_creds.create']);
  }
  return true;
}

export function canUpdateDiscoveryCreds(sessionUser) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.discovery_creds.update']);
  }
  return true;
}

export function canDeleteDiscoveryCreds(sessionUser) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.discovery_creds.delete']);
  }
  return true;
}

export function canReadDiscoveryJobs(sessionUser) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.discovery_jobs.read']);
  }
  return true;
}

export function canDeleteDiscoveryJobs(sessionUser) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.discovery_jobs.delete']);
  }
  return true;
}

export function canToggleDiscoveryJobStatus(sessionUser) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.discovery_jobs.toggle_status']);
  }
  return true;
}

export function canStartNodeDiscovery(sessionUser) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.node_discovery.start']);
  }
  return true;
}

export function canReadDiscoveredAssets(sessionUser) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.discovered_assets.read']);
  }
  return true;
}

export function canSyncDiscoveredAssets(sessionUser) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.discovered_assets.sync']);
  }
  return true;
}

/** Rule-based alerts export: v2 needs SIEM export action; legacy unchanged. */
export function canExportRuleAlerts(sessionUser) {
  if (usesV2CybersioRbac(sessionUser)) {
    const perms = getEffectivePermissions(sessionUser);
    return hasAnyPermission(perms, ['tbsiem.security_events.export']);
  }
  return true;
}