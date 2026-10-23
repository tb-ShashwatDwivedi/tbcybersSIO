import * as authService from '../services/auth/auth.service.js';
import * as otpService from '../services/auth/otp.service.js';
import * as ldapAuthService from '../services/auth/ldap-auth.service.js';
import * as passwordResetService from '../services/auth/password-reset.service.js';
import { getLdapProviders, isLdapEnabled } from '../config/ldap-registry.js';
import { sendSuccess } from '../lib/http-response.js';
import {
  clearAuthCookies,
  getRefreshTokenFromRequest,
  setAuthCookiesIfPresent,
} from '../lib/auth-cookies.js';

export async function login(req, res) {
  const body = req.body ?? {};
  const useLdap = body.useLdap === true || body.useLdap === 'true';
  if (useLdap) {
    return ldapLogin(req, res);
  }
  const data = await authService.login(body, req);
  setAuthCookiesIfPresent(res, data);
  return sendSuccess(res, data);
}

export async function ldapLogin(req, res) {
  const data = await ldapAuthService.ldapLogin(req.body, req);
  setAuthCookiesIfPresent(res, data);
  return sendSuccess(res, data);
}

/** Public list for login UI (configKey + name; no secrets). */
export async function listPublicLdapProviders(_req, res) {
  const providers = getLdapProviders().map((p) => ({
    id: p.id,
    name: p.name,
    loginDomains: p.loginDomains || [],
  }));
  return sendSuccess(res, {
    enabled: isLdapEnabled(),
    multiProvider: providers.length > 1,
    providers,
  });
}

export async function requestOtp(req, res) {
  const data = await otpService.requestEmailOtp(req.body, req);
  return sendSuccess(res, data);
}

export async function verifyOtp(req, res) {
  const data = await otpService.verifyEmailOtp(req.body, req);
  setAuthCookiesIfPresent(res, data);
  return sendSuccess(res, data);
}

export async function refresh(req, res) {
  const data = await authService.refresh(getRefreshTokenFromRequest(req), req);
  setAuthCookiesIfPresent(res, data);
  return sendSuccess(res, data);
}

export async function logout(req, res) {
  await authService.logout(req);
  clearAuthCookies(res);
  return sendSuccess(res, { message: 'Logged out' });
}

export async function me(req, res) {
  const data = await authService.getMe(req.user.id, req.tenantId);
  return sendSuccess(res, data);
}

export async function requestPasswordReset(req, res) {
  const data = await passwordResetService.requestPasswordReset(req.body, req);
  return sendSuccess(res, data);
}

export async function confirmPasswordReset(req, res) {
  const data = await passwordResetService.confirmPasswordReset(req.body, req);
  return sendSuccess(res, data);
}
