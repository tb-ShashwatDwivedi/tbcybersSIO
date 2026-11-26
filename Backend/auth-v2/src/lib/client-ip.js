/** Strip IPv4-mapped IPv6 prefix Express/node often uses for IPv4 sockets. */
function stripIPv4Mapped(ip) {
  const s = String(ip).trim();
  if (!s) return null;
  return s.replace(/^::ffff:/i, '') || null;
}

/**
 * Resolve the browser/client IP on requests forwarded by a trusted reverse proxy (e.g. dist-api-gateway).
 * Prefer X-Forwarded-For first hop, then X-Real-IP, then Express req.ip (requires trust proxy).
 */
export function getClientIpFromReq(req) {
  if (!req) return null;

  const xff = req.headers?.['x-forwarded-for'];
  if (xff != null) {
    const raw = Array.isArray(xff) ? xff[0] : String(xff);
    const first = raw.split(',')[0]?.trim();
    if (first) return stripIPv4Mapped(first);
  }

  const realIp = req.headers?.['x-real-ip'];
  if (realIp != null) {
    const s = (Array.isArray(realIp) ? realIp[0] : String(realIp)).trim();
    if (s) return stripIPv4Mapped(s);
  }

  const ip = req.ip ?? req.socket?.remoteAddress;
  if (ip) return stripIPv4Mapped(ip);
  return null;
}

/** Prefer `req.clientIp` from attachClientIp middleware; else resolve from headers / req.ip. */
export function resolveClientIp(req) {
  if (!req) return null;
  if (req.clientIp) return req.clientIp;
  return getClientIpFromReq(req);
}