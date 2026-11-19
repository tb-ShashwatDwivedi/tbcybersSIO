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
    return hasAnyCybersioPermission(sessionUser, ['cybersio.report.create', 'cybersio.report.update']);
  }
  return true;
}

export function canManageScheduledReports(sessionUser, userProfile, user_info) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, [
      'cybersio.schedule_report.create',
      'cybersio.schedule_report.update',
      'cybersio.schedule_report.delete',
      'cybersio.schedule_report.toggle_status',
    ]);
  }
  return legacyReportAdminAccess(userProfile, user_info);
}

export function canDeleteReportHistory(sessionUser, userProfile, user_info) {
  if (usesV2CybersioRbac(sessionUser)) {
    return hasAnyCybersioPermission(sessionUser, ['cybersio.report_history.delete']);
  }
  return legacyReportAdminAccess(userProfile, user_info);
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

/** Rule-based alerts export: v2 needs SIEM export action; legacy unchanged. */
export function canExportRuleAlerts(sessionUser) {
  if (usesV2CybersioRbac(sessionUser)) {
    const perms = getEffectivePermissions(sessionUser);
    return hasAnyPermission(perms, ['tbsiem.security_events.export']);
  }
  return true;
}