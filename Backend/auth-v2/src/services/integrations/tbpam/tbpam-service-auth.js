import { env } from '../../../config/env.js';
import { getAuthToken, extractPamAuthToken } from './tbpam-http.client.js';
import { tbpamDebug, tbpamWarn } from './tbpam-sync-logger.js';

let cachedServiceToken = null;
let cachedAt = 0;
const CACHE_MS = 5 * 60 * 1000;

export async function getServiceAuthHeaders() {
  const apiKey = (env.tbpamApiKey || '').trim();
  if (apiKey) {
    tbpamDebug('Service auth: X-API-Key');
    return { 'X-API-Key': apiKey };
  }

  const staticToken = (env.tbpamAdminToken || '').trim();
  if (staticToken) return { pam_token: staticToken };

  if (cachedServiceToken && Date.now() - cachedAt < CACHE_MS) {
    return { pam_token: cachedServiceToken };
  }

  const coreUsername = (env.tbpamCoreUsername || '').trim();
  const corePassword = env.tbpamCorePassword;
  if (!coreUsername || corePassword == null || corePassword === '') {
    tbpamWarn('No service auth configured (set TBPAM_API_KEY, TBPAM_ADMIN_TOKEN, or TBPAM_CORE_*)');
    return {};
  }

  const body = await getAuthToken({
    username: coreUsername,
    password: corePassword,
    clientIp: '127.0.0.1',
  });
  const token = extractPamAuthToken(body);
  if (token) {
    cachedServiceToken = token;
    cachedAt = Date.now();
    return { pam_token: token };
  }
  return {};
}
