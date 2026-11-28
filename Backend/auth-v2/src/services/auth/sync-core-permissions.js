import http from 'http';
import https from 'https';

/** First usable PAM origin. Accepts one URL, a comma list, or a JSON array. */
export function pamServiceBaseUrl(raw = process.env.TBPAM_SERVICE_URL) {
  let value = String(raw || '').trim();
  if (
    (value.startsWith("'") && value.endsWith("'"))
    || (value.startsWith('"') && value.endsWith('"'))
  ) {
    value = value.slice(1, -1).trim();
  }
  if (!value) return '';
  if (value.startsWith('[')) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed) && parsed[0]) {
        return String(parsed[0]).trim().replace(/\/+$/, '');
      }
    } catch {
      return '';
    }
  }
  if (value.includes(',')) {
    return value.split(',')[0].trim().replace(/^["']|["']$/g, '').replace(/\/+$/, '');
  }
  return value.replace(/\/+$/, '');
}

/** Login must still succeed when PAM or the core is down. */
export function syncCorePermissionsOnLogin(username, effectivePermissions) {
  const base = pamServiceBaseUrl();
  const name = String(username || '').trim();
  if (!base || !name) return Promise.resolve();

  let url;
  try {
    url = new URL('/internal/users/sync-core-permissions', base);
  } catch {
    return Promise.resolve();
  }

  const payload = { username: name };
  if (Array.isArray(effectivePermissions)) payload.effectivePermissions = effectivePermissions;
  const body = JSON.stringify(payload);
  const serviceKey = String(process.env.CYBERSIO_SERVICE_KEY || '').trim();
  const lib = url.protocol === 'https:' ? https : http;

  return new Promise((resolve) => {
    const req = lib.request({
      protocol: url.protocol,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname,
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'content-length': Buffer.byteLength(body),
        ...(serviceKey ? { 'x-auth-v2-service-key': serviceKey } : {}),
      },
      rejectUnauthorized: false,
      timeout: 20000,
    }, (res) => {
      res.resume();
      res.on('end', () => resolve());
    });
    req.on('error', () => resolve());
    req.on('timeout', () => {
      req.destroy();
      resolve();
    });
    req.end(body);
  });
}
