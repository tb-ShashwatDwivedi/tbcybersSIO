import { UnauthorizedError } from '../lib/app-error.js';
import {
  PERMISSION_CATALOG_SERVICE_KEY_HEADER,
  readServiceKeyFromRequest,
} from '../lib/permission-catalog-service-key.js';

/** Intent: automation routes (e.g. POST /roles/by-permission-keys) use shared secret only — no JWT. */
export function requirePermissionCatalogServiceKey(req, _res, next) {
  if (req.serviceKeyAuth) {
    return next();
  }
  if (readServiceKeyFromRequest(req)) {
    return next(new UnauthorizedError('Invalid x-auth-v2-service-key'));
  }
  return next(
    new UnauthorizedError(
      `Missing header ${PERMISSION_CATALOG_SERVICE_KEY_HEADER} (PERMISSION_CATALOG_SERVICE_API_KEY); access token is not required for this route`
    )
  );
}