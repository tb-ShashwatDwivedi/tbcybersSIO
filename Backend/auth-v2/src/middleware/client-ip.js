import { getClientIpFromReq } from '../lib/client-ip.js';

/** Attach resolved client IP once per request (after trust proxy + gateway headers). */
export function attachClientIp(req, _res, next) {
  req.clientIp = getClientIpFromReq(req);
  next();
}