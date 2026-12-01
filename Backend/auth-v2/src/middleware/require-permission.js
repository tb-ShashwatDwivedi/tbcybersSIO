import { ForbiddenError } from '../lib/app-error.js';
import { CYBERSIO_PRODUCT_CODE } from '../config/constants.js';
import {
  resolveUserPermissions,
  userHasSuperAdminRole,
} from '../services/permission.service.js';
import { recordAudit } from '../services/audit.service.js';

/** Intent: tbPAM platform admins manage IAM APIs without per-product user/role/profile/permission keys. */
export const TBPAM_ADMINISTER_PERMISSION = 'tbpam.administer.administer';

const TBPAM_IAM_BYPASS_RESOURCES = new Set([
  'user',
  'users',
  'role',
  'roles',
  'permission',
  'permissions',
  'profile',
  'profiles',
]);

export function tbpamAdministerBypasses(resource, permissions) {
  return TBPAM_IAM_BYPASS_RESOURCES.has(resource) && permissions.has(TBPAM_ADMINISTER_PERMISSION);
}

function attachExportAuditOnFinish(req, res, { resource, action, productCode, permissionKey }) {
  if (res.locals.exportAuditAttached) return;
  res.locals.exportAuditAttached = true;
  res.on('finish', () => {
    if (res.statusCode < 200 || res.statusCode >= 300) return;
    recordAudit(
      {
        tenantId: req.tenantId,
        eventType: 'AUTHORIZATION_ALLOWED',
        actorUserId: req.user?.id,
        productCode,
        resourceCode: resource,
        actionCode: action,
        permissionKey,
        decision: 'ALLOW',
        reason: 'Data export',
      },
      req
    );
  });
}

/** Intent: IAM routes also gate on product-console keys (e.g. tbsiem.role.read). */
function resolveMatchingPermissionKey(permissions, resource, action, productCode) {
  const primaryKey = `${productCode}.${resource}.${action}`;
  if (permissions.has(primaryKey)) return primaryKey;
  const suffix = `.${resource}.${action}`;
  for (const key of permissions) {
    if (key.endsWith(suffix) && key.length > suffix.length) return key;
  }
  return null;
}

export function requirePermission(resource, action, productCode = CYBERSIO_PRODUCT_CODE) {
  const permissionKey = `${productCode}.${resource}.${action}`;
  const auditExport = action === 'export';

  return async (req, res, next) => {
    try {
      if (await userHasSuperAdminRole(req.user.id, req.tenantId)) {
        if (auditExport) attachExportAuditOnFinish(req, res, { resource, action, productCode, permissionKey });
        return next();
      }
      const permissions = await resolveUserPermissions(req.user.id, req.tenantId);
      if (tbpamAdministerBypasses(resource, permissions)) {
        if (auditExport) attachExportAuditOnFinish(req, res, { resource, action, productCode, permissionKey });
        return next();
      }
      if (!permissions.has(permissionKey)) {
        throw new ForbiddenError(`Missing permission: ${permissionKey}`);
      }
      if (auditExport) attachExportAuditOnFinish(req, res, { resource, action, productCode, permissionKey });
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** Accept cybersio.{resource}.{action} or any {product}.{resource}.{action} (e.g. tbsiem.role.read). */
export function requirePermissionAnyProduct(resource, action) {
  const auditExport = action === 'export';

  return async (req, res, next) => {
    try {
      if (await userHasSuperAdminRole(req.user.id, req.tenantId)) {
        if (auditExport) {
          attachExportAuditOnFinish(req, res, {
            resource,
            action,
            productCode: CYBERSIO_PRODUCT_CODE,
            permissionKey: `${CYBERSIO_PRODUCT_CODE}.${resource}.${action}`,
          });
        }
        return next();
      }
      const permissions = await resolveUserPermissions(req.user.id, req.tenantId);
      if (tbpamAdministerBypasses(resource, permissions)) {
        if (auditExport) {
          attachExportAuditOnFinish(req, res, {
            resource,
            action,
            productCode: CYBERSIO_PRODUCT_CODE,
            permissionKey: TBPAM_ADMINISTER_PERMISSION,
          });
        }
        return next();
      }
      const matchedKey = resolveMatchingPermissionKey(permissions, resource, action, CYBERSIO_PRODUCT_CODE);
      if (!matchedKey) {
        throw new ForbiddenError(
          `Missing permission: ${CYBERSIO_PRODUCT_CODE}.${resource}.${action} or *.${resource}.${action}`
        );
      }
      if (auditExport) {
        const productCode = matchedKey.slice(0, matchedKey.length - `.${resource}.${action}`.length);
        attachExportAuditOnFinish(req, res, { resource, action, productCode, permissionKey: matchedKey });
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
