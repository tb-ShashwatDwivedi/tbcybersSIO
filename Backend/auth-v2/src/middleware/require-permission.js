import { ForbiddenError } from '../lib/app-error.js';
import { IAM_PRODUCT_CODE } from '../config/constants.js';
import {
  resolveUserPermissions,
  userHasSuperAdminRole,
} from '../services/permission.service.js';
import { recordAudit } from '../services/audit.service.js';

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

export function requirePermission(resource, action, productCode = IAM_PRODUCT_CODE) {
  const permissionKey = `${productCode}.${resource}.${action}`;
  const auditExport = action === 'export';

  return async (req, res, next) => {
    try {
      if (await userHasSuperAdminRole(req.user.id, req.tenantId)) {
        if (auditExport) attachExportAuditOnFinish(req, res, { resource, action, productCode, permissionKey });
        return next();
      }
      const permissions = await resolveUserPermissions(req.user.id, req.tenantId);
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
