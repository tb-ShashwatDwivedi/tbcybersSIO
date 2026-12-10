const axios = require('axios');
const crypto = require('crypto');
const https = require('https');

const httpsAgent = new https.Agent({ rejectUnauthorized: false });

/**
 * TBPAM_SERVICE_URL may be a single URL, comma-separated list, or JSON array
 * (including dotenv form TBPAM_SERVICE_URL='["https://host:4002","https://host2:4002"]').
 * Always returns the first usable origin with no trailing slash.
 */
const parseTbpamServiceBaseUrl = (raw, fallback = '') => {
  let s = String(raw || '').trim();
  if (!s) return fallback;

  if (
    (s.startsWith("'") && s.endsWith("'")) ||
    (s.startsWith('"') && s.endsWith('"'))
  ) {
    s = s.slice(1, -1).trim();
  }

  if (s.startsWith('[')) {
    const tryParse = (text) => {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const first = String(parsed[0] || '').trim().replace(/\/+$/, '');
        return first || fallback;
      }
      return null;
    };
    try {
      const fromJson = tryParse(s);
      if (fromJson) return fromJson;
    } catch (_e) {
      try {
        const fromSingleQuotes = tryParse(s.replace(/'/g, '"'));
        if (fromSingleQuotes) return fromSingleQuotes;
      } catch (_e2) {
        /* fall through */
      }
    }
  }

  if (s.includes(',')) {
    const first = s.split(',')[0].trim().replace(/^["']|["']$/g, '');
    if (first) return first.replace(/\/+$/, '');
  }

  return s.replace(/\/+$/, '');
};

const resolveTbpamServiceBaseUrl = (fallback = '') =>
  parseTbpamServiceBaseUrl(process.env.TBPAM_SERVICE_URL, fallback);

const isTbpamPeerConfigured = () => Boolean(resolveTbpamServiceBaseUrl());

/**
 * POST /internal/sso-session. Signs the exact JSON bytes with INTERNAL_SERVICE_SECRET.
 * Returns null when the peer URL or secret is unset so SSO can still finish.
 */
const tbpamSsoSession = async ({ username, forwardedFor }) => {
  const base = resolveTbpamServiceBaseUrl();
  const secret = String(process.env.INTERNAL_SERVICE_SECRET || '').trim();
  if (!base || !secret) return null;

  const path = '/internal/sso-session';
  const rawBody = JSON.stringify({ username });
  const timestamp = Date.now();
  const bodyHash = crypto.createHash('sha256').update(rawBody).digest('hex');
  const payload = `${timestamp}\nPOST\n${path}\n${bodyHash}`;
  const signature = crypto.createHmac('sha256', secret).update(payload).digest('hex');

  return axios({
    method: 'POST',
    url: `${base}${path}`,
    data: rawBody,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Forwarded-For': forwardedFor,
      'X-Internal-Timestamp': String(timestamp),
      'X-Internal-Signature': signature,
    },
    timeout: 20000,
    httpsAgent: base.startsWith('https://') ? httpsAgent : undefined,
    validateStatus: () => true,
    transformRequest: [(data) => data],
  });
};

const tbpamInternalRequest = async ({ method, path, body }) => {
  const base = resolveTbpamServiceBaseUrl();
  if (!base) {
    const err = new Error('TBPAM_SERVICE_URL is not configured');
    err.status = 503;
    throw err;
  }

  const isGet = String(method).toUpperCase() === 'GET' || String(method).toUpperCase() === 'HEAD';
  return axios({
    method,
    url: `${base}${path}`,
    data: isGet ? undefined : body,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    timeout: 20000,
    httpsAgent: base.startsWith('https://') ? httpsAgent : undefined,
    validateStatus: () => true,
  });
};

module.exports = {
  parseTbpamServiceBaseUrl,
  isTbpamPeerConfigured,
  resolveTbpamServiceBaseUrl,
  tbpamInternalRequest,
  tbpamSsoSession,
};
