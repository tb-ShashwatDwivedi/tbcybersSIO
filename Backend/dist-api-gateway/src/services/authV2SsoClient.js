const axios = require('axios');
const https = require('https');
const logger = require('../utils/logger');
const { parseServiceBaseUrl } = require('../utils/serviceEnvUrl');
const { getAuthV2AccessTokenFromReq } = require('../utils/authCookies');

const agent = new https.Agent({ rejectUnauthorized: false });

const authV2SsoEnabled = () => String(process.env.AUTH_V2_SSO || '').toLowerCase() === 'true';

function authV2BaseUrl() {
  const explicit = (process.env.AUTH_V2_BASE_URL || '').trim();
  if (explicit) return explicit.replace(/\/$/, '');
  return parseServiceBaseUrl(process.env.TBAUTH_SERVICE_URL, 'https://192.168.0.19:9010');
}

/**
 * Best-effort Auth v2 session. Null means the gateway login continues alone.
 */
async function issueAuthV2SsoSession(identity) {
  if (!authV2SsoEnabled()) return null;
  const key = (process.env.AUTH_V2_SERVICE_KEY || '').trim();
  if (!key) {
    logger.warn('Auth v2 SSO skipped: AUTH_V2_SERVICE_KEY unset');
    return null;
  }
  try {
    const response = await axios.post(`${authV2BaseUrl()}/v2/api/auth/sso/tbiam`, identity, {
      headers: {
        'x-auth-v2-service-key': key,
        ...(identity.clientIp ? { 'X-Forwarded-For': identity.clientIp } : {}),
      },
      timeout: 8000,
      httpsAgent: agent,
      validateStatus: () => true,
    });
    const accessToken = response.data?.data?.accessToken;
    const refreshToken = response.data?.data?.refreshToken;
    if (response.status !== 200 || !accessToken || !refreshToken) {
      logger.warn('Auth v2 SSO call failed', {
        status: response.status,
        message: response.data?.message || response.data?.error,
      });
      return null;
    }
    return { accessToken, refreshToken };
  } catch (error) {
    logger.warn('Auth v2 SSO call failed', { error: error.message });
    return null;
  }
}

/** Revoke the browser's Auth v2 session. Failures do not block gateway logout. */
async function revokeAuthV2SessionFromRequest(req) {
  if (!authV2SsoEnabled()) return;
  const accessToken = getAuthV2AccessTokenFromReq(req);
  if (!accessToken) return;
  try {
    await axios.post(`${authV2BaseUrl()}/v2/api/auth/logout`, {}, {
      headers: { Authorization: `Bearer ${accessToken}` },
      timeout: 5000,
      httpsAgent: agent,
      validateStatus: () => true,
    });
  } catch (error) {
    logger.warn('Auth v2 SSO logout skipped', { error: error.message });
  }
}

module.exports = {
  authV2SsoEnabled,
  issueAuthV2SsoSession,
  revokeAuthV2SessionFromRequest,
};
