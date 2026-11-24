import axios from 'axios';
import https from 'https';
import { resolveTbpamBaseUrl } from './tbpam.config.js';
import { env } from '../../../config/env.js';
import { tbpamDebug, tbpamWarn } from './tbpam-sync-logger.js';

const httpsAgent = new https.Agent({ rejectUnauthorized: false });

function axiosOpts(baseUrl) {
  const opts = { timeout: 20000, validateStatus: () => true };
  if (baseUrl.startsWith('https://') && !env.tbpamTlsRejectUnauthorized) {
    opts.httpsAgent = httpsAgent;
  }
  return opts;
}

export function normalizeClientIp(req) {
  const xff = req?.headers?.['x-forwarded-for'];
  if (xff != null && String(xff).trim() !== '') {
    const first = String(xff).split(',')[0].trim();
    return first.replace(/^::ffff:/i, '') || null;
  }
  const ip = req?.ip || req?.socket?.remoteAddress;
  if (!ip) return null;
  return String(ip).replace(/^::ffff:/i, '');
}

export async function getAuthToken({ username, password, guacTotp, clientIp }) {
  const base = resolveTbpamBaseUrl();
  if (!base || !clientIp) return null;

  const params = { username: username ?? '', password: password ?? '' };
  const totp = guacTotp != null ? String(guacTotp).trim() : '';
  if (totp) params['guac-totp'] = totp;

  tbpamDebug('getAuthToken request', { username, clientIp, baseUrl: base });

  try {
    const response = await axios.get(`${base}/v1/tbpam/getAuthToken`, {
      params,
      headers: { Accept: 'application/json', 'X-Forwarded-For': clientIp },
      ...axiosOpts(base),
    });
    const body = response.data;
    const httpStatus = body?.status ?? response.status;
    if (httpStatus >= 400) {
      tbpamWarn('getAuthToken error response', {
        username,
        httpStatus,
        message: body?.message,
      });
    }
    return body;
  } catch (err) {
    tbpamWarn('getAuthToken network error', { username, message: err.message });
    return null;
  }
}

export function extractPamAuthToken(response) {
  if (!response) return null;
  if (typeof response === 'string') return response;
  if (typeof response.authToken === 'string') return response.authToken;
  if (response.data?.authToken) return response.data.authToken;
  if (typeof response.data === 'string') return response.data;
  return null;
}

export function buildPamLoginPayload(tbpamresponse) {
  const authToken = extractPamAuthToken(tbpamresponse);
  if (!authToken) {
    return { tbpamToken: null, tbpamresponse: tbpamresponse || null };
  }
  const normalized =
    tbpamresponse && typeof tbpamresponse === 'object'
      ? { ...tbpamresponse, authToken }
      : { authToken, status: 200 };
  return { tbpamToken: normalized, tbpamresponse: normalized };
}