import { ForbiddenError } from './app-error.js';
import { CYBERSIO_PRODUCT_CODE } from '../config/constants.js';
import {
  resolveUserPermissions,
  userHasSuperAdminRole,
} from '../services/permission.service.js';

// API permission will get bypassed if permission `tbpam.administer.administer` is present. (for users , roles , permissions , profiles etc)
import { tbpamAdministerBypasses } from '../middleware/require-permission.js';

function permissionSuffix(resource, action) {
  return `.${resource}.${action}`;
}

export async function userCanAdminProductCatalog(req, productCode, resource, action) {
  if (req.serviceKeyAuth) {
    return true;
  }
  if (await userHasSuperAdminRole(req.user.id, req.tenantId)) {
    return true;
  }
  const perms = await resolveUserPermissions(req.user.id, req.tenantId);
  if (tbpamAdministerBypasses(resource, perms)) {
    return true;
  }
  const normalized = String(productCode || '').trim().toLowerCase();
  const suffix = permissionSuffix(resource, action);
  const iamKey = `${CYBERSIO_PRODUCT_CODE}${suffix}`;

  if (normalized === CYBERSIO_PRODUCT_CODE) {
    return perms.has(iamKey);
  }
  return perms.has(`${normalized}${suffix}`);
}

export async function assertProductCatalogAdmin(req, productCode, resource, action) {
  const allowed = await userCanAdminProductCatalog(req, productCode, resource, action);
  if (!allowed) {
    const code = String(productCode || CYBERSIO_PRODUCT_CODE).toLowerCase();
    throw new ForbiddenError(`Missing permission: ${code}.${resource}.${action}`);
  }
}

export function requireCatalogAdmin(resource, action) {
  const suffix = permissionSuffix(resource, action);
  const iamKey = `${CYBERSIO_PRODUCT_CODE}${suffix}`;

  return async (req, _res, next) => {
    try {
      if (req.serviceKeyAuth) {
        return next();
      }
      if (await userHasSuperAdminRole(req.user.id, req.tenantId)) {
        return next();
      }
      const perms = await resolveUserPermissions(req.user.id, req.tenantId);
      // Intent: same tbPAM administer bypass as requirePermissionAnyProduct on IAM mutations.
      if (tbpamAdministerBypasses(resource, perms)) {
        return next();
      }
      if (perms.has(iamKey)) {
        return next();
      }
      const hasProductScoped = [...perms].some(
        (key) => key.endsWith(suffix) && key !== iamKey
      );
      if (hasProductScoped) {
        return next();
      }
      throw new ForbiddenError(`Missing permission: ${iamKey} or a product-scoped ${resource}.${action}`);
    } catch (err) {
      next(err);
    }
  };
}
