/**
 * First client IP for sessions/audit: X-Forwarded-For (left-most) then Express req.ip.
 */
const clientIpFromReq = (req) => {
  const forwardedForHeader = req.headers['x-forwarded-for'];
  if (typeof forwardedForHeader === 'string' && forwardedForHeader.trim()) {
    return forwardedForHeader.split(',')[0].trim();
  }
  if (req?.ip) {
    return String(req.ip).trim();
  }
  return undefined;
};

module.exports = { clientIpFromReq };