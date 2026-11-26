import { tryPermissionCatalogServiceKeyAuth } from '../lib/permission-catalog-service-key.js';

/** Run before `authenticate`; valid catalog-create service key sets `req.serviceKeyAuth` and skips the access token. */
export async function tryPermissionCatalogServiceKey(req, _res, next) {
  try {
    await tryPermissionCatalogServiceKeyAuth(req);
    next();
  } catch (err) {
    next(err);
  }
}