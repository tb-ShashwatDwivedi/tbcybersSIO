import { env } from '../config/env.js';

function parsePositiveInt(value, fallback) {
  const n = parseInt(value, 10);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return n;
}

/**
 * Tenant settings shape:
 * { "session": { "idle_timeout_seconds": 1800, "max_concurrent_sessions": 5 } }
 */
export function getSessionPolicyFromTenantSettings(settings) {
  const root = settings && typeof settings === 'object' ? settings : {};
  const session = root.session && typeof root.session === 'object' ? root.session : {};

  const idleTimeoutSeconds = parsePositiveInt(
    session.idle_timeout_seconds ?? session.idleTimeoutSeconds,
    env.defaultSessionIdleTimeoutSeconds
  );

  const maxConcurrentSessions = parsePositiveInt(
    session.max_concurrent_sessions ?? session.maxConcurrentSessions,
    env.defaultMaxConcurrentSessions
  );

  return {
    idleTimeoutSeconds: Math.min(idleTimeoutSeconds, 86400 * 30),
    maxConcurrentSessions: Math.min(maxConcurrentSessions, 100),
  };
}

export function isSessionIdle(lastActivityAt, idleTimeoutSeconds, now = new Date()) {
  if (!lastActivityAt) return false;
  const last = new Date(lastActivityAt);
  if (Number.isNaN(last.getTime())) return false;
  const idleMs = idleTimeoutSeconds * 1000;
  return now.getTime() - last.getTime() > idleMs;
}
