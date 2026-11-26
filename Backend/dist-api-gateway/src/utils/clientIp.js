/** First client IP for upstream auth-v2 audit/session (matches auth-v2 getClientIpFromReq). */
function stripIPv4Mapped(ip) {
  return String(ip).trim().replace(/^::ffff:/i, '') || null;
}

function resolveClientIpFromReq(req) {
  if (!req) return null;
  const xff = req.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    const first = xff.split(',')[0].trim();
    if (first) return stripIPv4Mapped(first);
  }
  const realIp = req.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return stripIPv4Mapped(realIp);
  }
  const ip = req.ip || req.socket?.remoteAddress;
  return ip ? stripIPv4Mapped(ip) : null;
}

module.exports = { resolveClientIpFromReq, stripIPv4Mapped };