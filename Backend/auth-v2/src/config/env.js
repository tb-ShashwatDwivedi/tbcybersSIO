import dotenv from 'dotenv';

dotenv.config();

const required = ['PGHOST', 'PGUSER', 'PGPASSWORD', 'PGDATABASE', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'];

for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

/** Express trust proxy: hop count, true, or false. Default 1 = single trusted reverse proxy (dist-api-gateway). */
function parseTrustProxy(raw) {
  if (raw === undefined || raw === '') return 1;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) ? n : 1;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  /** Trust X-Forwarded-* from dist-api-gateway only; unsafe if auth-v2 is reachable without a trusted proxy. */
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  port: parseInt(process.env.PORT || '3000', 10),
  pgHost: process.env.PGHOST,
  pgPort: parseInt(process.env.PGPORT || '5432', 10),
  pgUser: process.env.PGUSER,
  pgPassword: process.env.PGPASSWORD,
  pgDatabase: process.env.PGDATABASE,
  pgSchema: process.env.PGSCHEMA || 'cybersio',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET,
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET,
  jwtAccessTtlSeconds: parseInt(process.env.JWT_ACCESS_TTL_SECONDS || '900', 10),
  jwtRefreshTtlSeconds: parseInt(process.env.JWT_REFRESH_TTL_SECONDS || '604800', 10),
  /** Default when tenant.settings.session.idle_timeout_seconds is unset */
  defaultSessionIdleTimeoutSeconds: parseInt(process.env.SESSION_IDLE_TIMEOUT_SECONDS || '1800', 10),
  /** Default when tenant.settings.session.max_concurrent_sessions is unset */
  defaultMaxConcurrentSessions: parseInt(process.env.MAX_CONCURRENT_SESSIONS || '5', 10),
  passwordResetTtlSeconds: parseInt(process.env.PASSWORD_RESET_TTL_SECONDS || '3600', 10),
  logLevel: process.env.LOG_LEVEL || 'info',
  logDir: process.env.LOG_DIR || 'logs',
  corsOrigin: process.env.ALLOWED_ORIGINS || process.env.CORS_ORIGIN || 'http://localhost:5173',
  serverType: (process.env.SERVER_TYPE || 'http').toLowerCase(),
  keyPath: process.env.KEY_PATH,
  certPath: process.env.CERT_PATH,
  notificationEngineBaseUrl: process.env.NOTIFICATION_ENGINE_BASE_URL || '',
  notificationEngineApiKey: process.env.NOTIFICATION_ENGINE_API_KEY || '',
  // false = allow self-signed / invalid TLS (sets https rejectUnauthorized: false)
  notificationEngineTlsRejectUnauthorized:
    process.env.NOTIFICATION_ENGINE_TLS_REJECT_UNAUTHORIZED !== 'false' || true,
  otpTtlSeconds: parseInt(process.env.OTP_TTL_SECONDS || '600', 10),
  otpLength: parseInt(process.env.OTP_LENGTH || '6', 10),
  ldapDefaultRoleName: process.env.LDAP_DEFAULT_ROLE_NAME || '',
  ldapSyncIntervalMs: parseInt(process.env.LDAP_SYNC_INTERVAL_MS || '3600000', 10),
  ldapSyncOnBoot: process.env.LDAP_SYNC_ON_BOOT !== 'false',
  cookieSameSite: (process.env.COOKIE_SAME_SITE || 'none').toLowerCase(),
  cookieDomain: process.env.COOKIE_DOMAIN || '',
  /** Browser Max-Age for cybersio_access_token. Unset follows JWT_ACCESS_TTL_SECONDS. */
  cookieAccessTtlSeconds: parseInt(
    process.env.COOKIE_ACCESS_TTL_SECONDS || process.env.JWT_ACCESS_TTL_SECONDS || '900',
    10
  ),
  licenseHmacSecret: process.env.LICENSE_HMAC_SECRET || '',
  defaultProductLicenseStatus: process.env.DEFAULT_PRODUCT_LICENSE_STATUS || 'issued',
  /** false = login/refresh omit accessToken & refreshToken from JSON (HttpOnly cookies only) */
  authReturnTokensInBody: process.env.AUTH_RETURN_TOKENS_IN_BODY === 'true',
  /** When set, POST catalog seed/write routes (/permissions*, /roles/seed) accept x-auth-v2-service-key instead of a user session */
  permissionCatalogServiceApiKey: process.env.PERMISSION_CATALOG_SERVICE_API_KEY || 'your-long-random-secret',
  /** Off: ignore cybersio_v2_* so a gateway JWT in Authorization stays the session. */
  authV2Sso: process.env.AUTH_V2_SSO === 'true',
  authV2AccessCookie: process.env.AUTH_V2_ACCESS_COOKIE_NAME || 'cybersio_v2_access_token',
  authV2RefreshCookie: process.env.AUTH_V2_REFRESH_COOKIE_NAME || 'cybersio_v2_refresh_token',
  tbpamServiceUrl: process.env.TBPAM_SERVICE_URL || '',
  tbpamGatewayBaseUrl: process.env.TBPAM_GATEWAY_BASE_URL || '',
  tbpamApiKey: process.env.TBPAM_API_KEY || '',
  tbpamAdminToken: process.env.TBPAM_ADMIN_TOKEN || '',
  tbpamCoreUsername: process.env.TBPAM_CORE_USERNAME || '',
  tbpamCorePassword: process.env.TBPAM_CORE_PASSWORD || '',
  tbpamTlsRejectUnauthorized: false,
  /** Unset or empty = sync enabled; only explicit false disables */
  tbpamSyncOnRegister: process.env.TBPAM_SYNC_ON_REGISTER !== 'false',
  tbpamSyncOnUpdate: process.env.TBPAM_SYNC_ON_UPDATE !== 'false',
  tbpamSyncOnDelete: process.env.TBPAM_SYNC_ON_DELETE !== 'false',
  tbpamSyncOnLogin: process.env.TBPAM_SYNC_ON_LOGIN !== 'false',
  tbpamSyncMaxAttempts: parseInt(process.env.TBPAM_SYNC_MAX_ATTEMPTS || '8', 10),
  tbpamSyncPollMs: parseInt(process.env.TBPAM_SYNC_POLL_MS || '60000', 10),
};

if (env.serverType === 'https' && (!env.keyPath || !env.certPath)) {
  throw new Error('SERVER_TYPE=https requires KEY_PATH and CERT_PATH');
}
