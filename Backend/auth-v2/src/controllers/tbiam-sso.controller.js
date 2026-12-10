import { UnauthorizedError } from '../lib/app-error.js';
import { sendSuccess } from '../lib/http-response.js';
import {
  isValidPermissionCatalogServiceKey,
  readServiceKeyFromRequest,
} from '../lib/permission-catalog-service-key.js';
import { tbiamSsoLogin } from '../services/auth/tbiam-sso.service.js';

/** Service key only. Tokens stay in JSON for the gateway; this route does not set browser cookies. */
export async function tbiamSso(req, res) {
  const key = readServiceKeyFromRequest(req);
  if (!isValidPermissionCatalogServiceKey(key)) {
    throw new UnauthorizedError(key ? 'Invalid x-auth-v2-service-key' : 'Missing x-auth-v2-service-key');
  }
  const data = await tbiamSsoLogin(req.body, req);
  return sendSuccess(res, data);
}
