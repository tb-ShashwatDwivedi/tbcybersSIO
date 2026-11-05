import { ForbiddenError } from '../lib/app-error.js';
import { IAM_PRODUCT_CODE } from '../config/constants.js';
import {
  resolveUserPermissions,
  userHasSuperAdminRole,
} from '../services/permission.service.js';

export function requirePermission(resource, action, productCode = IAM_PRODUCT_CODE) {
  const permissionKey = `${productCode}.${resource}.${action}`;

  return async (req, _res, next) => {
    try {
      if (await userHasSuperAdminRole(req.user.id, req.tenantId)) {
        return next();
      }
      const permissions = await resolveUserPermissions(req.user.id, req.tenantId);
      if (!permissions.has(permissionKey)) {
        throw new ForbiddenError(`Missing permission: ${permissionKey}`);
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
