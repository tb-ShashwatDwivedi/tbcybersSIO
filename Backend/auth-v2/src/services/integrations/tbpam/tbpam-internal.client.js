import axios from 'axios';
import https from 'https';
import { resolveTbpamBaseUrl, isTbpamPeerConfigured } from './tbpam.config.js';
import { env } from '../../../config/env.js';
import { getServiceAuthHeaders } from './tbpam-service-auth.js';
import { tbpamDebug, tbpamWarn } from './tbpam-sync-logger.js';

const httpsAgent = new https.Agent({ rejectUnauthorized: false });

async function internalRequest({ method, path, body, logMeta = {} }) {
  if (!isTbpamPeerConfigured()) {
    const err = new Error('TBPAM_SERVICE_URL is not configured');
    err.code = 'TBPAM_NOT_CONFIGURED';
    throw err;
  }
  const base = resolveTbpamBaseUrl();
  const serviceHeaders = await getServiceAuthHeaders();
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...serviceHeaders,
  };

  tbpamDebug('internal API request', {
    method,
    path,
    baseUrl: base,
    hasServiceAuth: Boolean(Object.keys(serviceHeaders).length),
    username: logMeta.username,
  });

  if (!Object.keys(serviceHeaders).length) {
    tbpamWarn('internal API call without TBPAM_API_KEY or service token — may be rejected', {
      path,
      username: logMeta.username,
    });
  }

  const opts = {
    method,
    url: `${base}${path}`,
    headers,
    data: method === 'GET' || method === 'HEAD' ? undefined : body,
    timeout: 20000,
    validateStatus: () => true,
  };
  if (base.startsWith('https://') && !env.tbpamTlsRejectUnauthorized) {
    opts.httpsAgent = httpsAgent;
  }
  const response = await axios(opts);
  tbpamDebug('internal API response', {
    path,
    username: logMeta.username,
    httpStatus: response.status,
    message: response.data?.message,
  });
  return { status: response.status, data: response.data };
}

export async function internalUpsertUser({ username, password, email, disabled = false }) {
  return internalRequest({
    method: 'POST',
    path: '/internal/users/upsert',
    body: { username, password, email, disabled },
    logMeta: { username },
  });
}

export async function internalDeleteUser({ username }) {
  return internalRequest({
    method: 'DELETE',
    path: '/internal/users/by-username',
    body: { username },
    logMeta: { username },
  });
}