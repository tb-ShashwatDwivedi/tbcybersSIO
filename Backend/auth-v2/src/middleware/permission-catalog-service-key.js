import { tryPermissionCatalogServiceKeyAuth } from '../lib/permission-catalog-service-key.js';

/** Run before `authenticate`; valid POST /permissions service key sets `req.serviceKeyAuth`. */
export async function tryPermissionCatalogServiceKey(req, _res, next) {
  try {
    await tryPermissionCatalogServiceKeyAuth(req);
    next();
  } catch (err) {
    next(err);
  }
}