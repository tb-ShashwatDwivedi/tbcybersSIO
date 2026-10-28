const { query } = require('../database/db');
const auditLog = require('./auditLog');
const logger = require('../utils/logger');
const { isLdapManagedUser, isLdapManagedUserId } = require('./userAuthSource');
const { isUserSuperAdmin } = require('./userRolePolicy');
const { sendAccountLockedEmail } = require('../utils/notification');

const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_LOCK_MINUTES = 15;
const DEFAULT_ATTEMPT_WINDOW_MINUTES = 15;
const DEFAULT_PERMANENT_ESCALATION_ATTEMPTS = 10;
const DEFAULT_PERMANENT_ESCALATION_WINDOW_MINUTES = 60;
const MAX_ATTEMPTS_CAP = 50;
const MAX_LOCK_MINUTES_CAP = 24 * 60;
const MAX_WINDOW_MINUTES_CAP = 24 * 60;

const LOCK_TYPE_TEMPORARY = 'temporary';
const LOCK_TYPE_PERMANENT = 'permanent';

const SETTING_KEYS = {
  enabled: 'account_lockout_enabled',
  temporaryEnabled: 'account_lockout_temporary_enabled',
  permanentEnabled: 'account_lockout_permanent_enabled',
  lockoutType: 'account_lockout_mode',
  maxAttempts: 'account_lockout_max_attempts',
  durationMinutes: 'account_lockout_duration_minutes',
  attemptWindowMinutes: 'account_lockout_attempt_window_minutes',
  permanentEscalationAttempts: 'account_lockout_permanent_escalation_attempts',
  permanentEscalationWindowMinutes: 'account_lockout_permanent_escalation_window_minutes',
  manualOnly: 'account_lockout_manual_only',
};

let policyCache = { policy: null, fetchedAt: 0 };
const POLICY_CACHE_MS = 30_000;

const parseBool = (value, defaultValue = true) => {
  if (value === undefined || value === null || value === '') return defaultValue;
  const s = String(value).trim().toLowerCase();
  if (['false', '0', 'no', 'off'].includes(s)) return false;
  return true;
};

const normalizeLockoutType = (raw, manualOnlyLegacy) => {
  const value = String(raw || '').trim().toLowerCase();
  if (value === 'temporary' || value === 'permanent' || value === 'both') {
    return value;
  }
  if (manualOnlyLegacy) return 'permanent';
  return 'temporary';
};

const buildPolicyFromMap = (map) => {
  const manualUnlockOnly = parseBool(map[SETTING_KEYS.manualOnly], false);
  const lockoutType = normalizeLockoutType(map[SETTING_KEYS.lockoutType], manualUnlockOnly);

  let maxFailedAttempts = Number(map[SETTING_KEYS.maxAttempts] ?? DEFAULT_MAX_ATTEMPTS);
  if (!Number.isFinite(maxFailedAttempts) || maxFailedAttempts < 1) {
    maxFailedAttempts = DEFAULT_MAX_ATTEMPTS;
  }
  maxFailedAttempts = Math.min(Math.floor(maxFailedAttempts), MAX_ATTEMPTS_CAP);

  let attemptWindowMinutes = Number(
    map[SETTING_KEYS.attemptWindowMinutes] ?? DEFAULT_ATTEMPT_WINDOW_MINUTES
  );
  if (!Number.isFinite(attemptWindowMinutes) || attemptWindowMinutes < 1) {
    attemptWindowMinutes = DEFAULT_ATTEMPT_WINDOW_MINUTES;
  }
  attemptWindowMinutes = Math.min(Math.floor(attemptWindowMinutes), MAX_WINDOW_MINUTES_CAP);

  let lockDurationMinutes = Number(
    map[SETTING_KEYS.durationMinutes] ?? DEFAULT_LOCK_MINUTES
  );
  if (!Number.isFinite(lockDurationMinutes) || lockDurationMinutes < 1) {
    lockDurationMinutes = DEFAULT_LOCK_MINUTES;
  }
  lockDurationMinutes = Math.min(Math.floor(lockDurationMinutes), MAX_LOCK_MINUTES_CAP);

  let permanentEscalationAttempts = Number(
    map[SETTING_KEYS.permanentEscalationAttempts] ?? DEFAULT_PERMANENT_ESCALATION_ATTEMPTS
  );
  if (!Number.isFinite(permanentEscalationAttempts) || permanentEscalationAttempts < 1) {
    permanentEscalationAttempts = DEFAULT_PERMANENT_ESCALATION_ATTEMPTS;
  }
  permanentEscalationAttempts = Math.min(Math.floor(permanentEscalationAttempts), MAX_ATTEMPTS_CAP);

  let permanentEscalationWindowMinutes = Number(
    map[SETTING_KEYS.permanentEscalationWindowMinutes] ??
      DEFAULT_PERMANENT_ESCALATION_WINDOW_MINUTES
  );
  if (!Number.isFinite(permanentEscalationWindowMinutes) || permanentEscalationWindowMinutes < 1) {
    permanentEscalationWindowMinutes = DEFAULT_PERMANENT_ESCALATION_WINDOW_MINUTES;
  }
  permanentEscalationWindowMinutes = Math.min(
    Math.floor(permanentEscalationWindowMinutes),
    MAX_WINDOW_MINUTES_CAP
  );

  const temporaryEnabled =
    map[SETTING_KEYS.temporaryEnabled] !== undefined
      ? parseBool(map[SETTING_KEYS.temporaryEnabled], true)
      : lockoutType === 'temporary' || lockoutType === 'both';
  const permanentEnabled =
    map[SETTING_KEYS.permanentEnabled] !== undefined
      ? parseBool(map[SETTING_KEYS.permanentEnabled], false)
      : lockoutType === 'permanent' || lockoutType === 'both' || manualUnlockOnly;

  return {
    enabled: parseBool(map[SETTING_KEYS.enabled], true),
    lockoutType,
    temporaryEnabled,
    permanentEnabled,
    maxFailedAttempts,
    attemptWindowMinutes,
    lockDurationMinutes,
    permanentEscalationAttempts,
    permanentEscalationWindowMinutes,
    manualUnlockOnly: lockoutType === 'permanent' && !temporaryEnabled,
  };
};

const isPermanentLockRow = (row) => {
  if (!row) return false;
  if (row.account_lock_type === LOCK_TYPE_PERMANENT) return true;
  const until = row.locked_until;
  return until === 'infinity' || until === Infinity;
};

const isLockedRow = (row) => {
  if (row?.account_lock_type === LOCK_TYPE_PERMANENT) return true;
  if (!row?.locked_until) return false;
  if (isPermanentLockRow(row)) return true;
  const untilMs = new Date(row.locked_until).getTime();
  if (!Number.isFinite(untilMs)) return false;
  return untilMs > Date.now();
};

const getIndependentLoginBlockReasons = (user = {}) => {
  const reasons = [];
  if (user.user_active_status === false) {
    reasons.push('ACCOUNT_INACTIVE');
  }
  if (user.password_expired === true) {
    reasons.push('PASSWORD_EXPIRED');
  }
  if (user.external_directory_blocked === true) {
    reasons.push('EXTERNAL_DIRECTORY_RESTRICTION');
  }
  return reasons;
};

const notifyAccountLockedByEmail = async (userId, username, lockType) => {
  try {
    if (await isUserSuperAdmin(userId)) return;
    if (await isLdapManagedUserId(userId)) return;
    const emailResult = await query(
      `SELECT user_email FROM users WHERE user_id = $1 LIMIT 1`,
      [userId]
    );
    const to = emailResult.rows[0]?.user_email;
    if (!to) return;
    await sendAccountLockedEmail({
      to,
      username: username || 'user',
      lockType: lockType === LOCK_TYPE_PERMANENT ? 'permanent' : 'temporary',
    });
  } catch (err) {
    logger.warn('Account locked notification email failed', {
      userId,
      error: err.message,
    });
  }
};

const writeLockoutAudit = async ({
  event,
  targetUserId = null,
  targetUsername = null,
  ipAddress,
  userAgent,
  statusCode = 200,
  metadata = {},
  actorUserId = null,
  actorUsername = null,
}) => {
  try {
    if (targetUserId && (await isUserSuperAdmin(targetUserId))) {
      return;
    }
    await auditLog.insertLog({
      userId: actorUserId,
      username: actorUsername || targetUsername,
      serviceName: 'authentication',
      method: 'AUTH',
      endpoint: '/api/auth/security/account-lockout',
      statusCode,
      ipAddress,
      userAgent,
      metadata: {
        event,
        targetUserId,
        targetUsername,
        ...metadata,
      },
      summary: `${event} - ${statusCode >= 200 && statusCode < 300 ? 'Success' : 'Failed'}`,
    });
  } catch (err) {
    logger.warn('Account lockout audit failed', { error: err.message, event });
  }
};

const getAccountLockoutPolicy = async () => {
  const now = Date.now();
  if (policyCache.policy && now - policyCache.fetchedAt < POLICY_CACHE_MS) {
    return policyCache.policy;
  }

  const result = await query(
    `SELECT setting_name, setting_value FROM security_settings
     WHERE setting_name = ANY($1::text[])`,
    [Object.values(SETTING_KEYS)]
  );
  const map = {};
  for (const row of result.rows) {
    map[row.setting_name] = row.setting_value;
  }
  const policy = buildPolicyFromMap(map);
  policyCache = { policy, fetchedAt: now };
  return policy;
};

const invalidatePolicyCache = () => {
  policyCache = { policy: null, fetchedAt: 0 };
};

const windowExpired = (windowStartedAt, windowMinutes) => {
  if (!windowStartedAt) return true;
  const startedMs = new Date(windowStartedAt).getTime();
  if (!Number.isFinite(startedMs)) return true;
  return Date.now() - startedMs > windowMinutes * 60 * 1000;
};

const describeLockState = (row) => {
  if (!isLockedRow(row)) {
    return { locked: false, lockType: null, reason: null };
  }
  if (isPermanentLockRow(row)) {
    return {
      locked: true,
      lockType: LOCK_TYPE_PERMANENT,
      reason: 'Account permanently locked due to repeated failed sign-in attempts.',
    };
  }
  return {
    locked: true,
    lockType: LOCK_TYPE_TEMPORARY,
    reason: 'Account temporarily locked due to too many failed sign-in attempts.',
    lockedUntil: row.locked_until,
  };
};

const clearExpiredLockIfNeeded = async (userId, row) => {
  if (!row?.locked_until || isPermanentLockRow(row)) return row;
  if (isLockedRow(row)) return row;

  await query(
    `UPDATE users
     SET failed_login_attempts = 0,
         locked_until = NULL,
         account_lock_type = NULL,
         failed_login_window_started_at = NULL,
         updated_at = CURRENT_TIMESTAMP
     WHERE user_id = $1`,
    [userId],
    { isWrite: true }
  );
  return {
    ...row,
    failed_login_attempts: 0,
    locked_until: null,
    account_lock_type: null,
    failed_login_window_started_at: null,
  };
};

const assertUserMayAuthenticate = async (userId, username, auditMeta = {}) => {
  const policy = await getAccountLockoutPolicy();
  if (!policy.enabled) return;
  if (await isUserSuperAdmin(userId)) return;
  if (await isLdapManagedUserId(userId)) return;

  const result = await query(
    `SELECT user_id, failed_login_attempts, locked_until, account_lock_type,
            failed_login_window_started_at, user_active_status
     FROM users WHERE user_id = $1`,
    [userId]
  );
  const row = result.rows[0];
  if (!row) return;

  const cleared = await clearExpiredLockIfNeeded(userId, row);
  if (!isLockedRow(cleared)) return;

  const lockState = describeLockState(cleared);
  await writeLockoutAudit({
    event: 'ACCOUNT_LOCKED_LOGIN_ATTEMPT',
    targetUserId: userId,
    targetUsername: username,
    statusCode: 403,
    metadata: { lockType: lockState.lockType },
    ...auditMeta,
  });

  const err = new Error(
    lockState.lockType === LOCK_TYPE_PERMANENT
      ? 'Account is permanently locked. Contact an administrator to reactivate your account.'
      : 'Account is temporarily locked due to too many failed sign-in attempts. Try again later or contact an administrator.'
  );
  err.status = 403;
  err.code = lockState.lockType === LOCK_TYPE_PERMANENT ? 'ACCOUNT_PERMANENTLY_LOCKED' : 'ACCOUNT_LOCKED';
  throw err;
};

const shouldEscalateToPermanent = (policy, attempts, windowStartedAt) => {
  if (!policy.permanentEnabled) return false;
  if (policy.lockoutType === 'permanent') return true;
  if (!policy.temporaryEnabled && policy.permanentEnabled) return true;
  if (policy.lockoutType !== 'both') return false;
  if (attempts < policy.permanentEscalationAttempts) return false;
  return !windowExpired(windowStartedAt, policy.permanentEscalationWindowMinutes);
};

const recordFailedPasswordAttempt = async (userId, username, auditMeta = {}) => {
  const policy = await getAccountLockoutPolicy();
  if (!policy.enabled) return { locked: false };
  if (await isUserSuperAdmin(userId)) return { locked: false };
  if (await isLdapManagedUserId(userId)) return { locked: false };

  const existing = await query(
    `SELECT failed_login_attempts, failed_login_window_started_at, locked_until, account_lock_type
     FROM users WHERE user_id = $1`,
    [userId]
  );
  const prior = existing.rows[0] || {};
  if (isLockedRow(prior)) {
    return { locked: true, lockType: describeLockState(prior).lockType };
  }

  let attempts = Number(prior.failed_login_attempts) || 0;
  let windowStartedAt = prior.failed_login_window_started_at;
  if (windowExpired(windowStartedAt, policy.attemptWindowMinutes)) {
    attempts = 0;
    windowStartedAt = null;
  }

  attempts += 1;
  if (!windowStartedAt) {
    windowStartedAt = new Date().toISOString();
  }

  let lockedUntil = null;
  let lockType = null;
  if (attempts >= policy.maxFailedAttempts) {
    const permanent = shouldEscalateToPermanent(policy, attempts, windowStartedAt);
    if (permanent) {
      lockedUntil = 'infinity';
      lockType = LOCK_TYPE_PERMANENT;
    } else if (policy.temporaryEnabled) {
      lockedUntil = new Date(Date.now() + policy.lockDurationMinutes * 60 * 1000).toISOString();
      lockType = LOCK_TYPE_TEMPORARY;
    } else if (policy.permanentEnabled) {
      lockedUntil = 'infinity';
      lockType = LOCK_TYPE_PERMANENT;
    } else {
      lockedUntil = new Date(Date.now() + policy.lockDurationMinutes * 60 * 1000).toISOString();
      lockType = LOCK_TYPE_TEMPORARY;
    }
  }

  let lockUntilExpr = 'locked_until';
  const params = [userId, attempts, windowStartedAt];
  if (lockedUntil === 'infinity') {
    lockUntilExpr = `'infinity'::timestamptz`;
  } else if (lockedUntil) {
    params.push(lockedUntil);
    lockUntilExpr = `$${params.length}::timestamptz`;
  }

  params.push(lockType);
  const lockTypeParam = `$${params.length}`;

  const result = await query(
    `UPDATE users
     SET failed_login_attempts = $2,
         failed_login_window_started_at = $3,
         locked_until = ${lockedUntil ? lockUntilExpr : 'locked_until'},
         account_lock_type = CASE WHEN ${lockTypeParam}::text IS NOT NULL THEN ${lockTypeParam}
           ELSE account_lock_type END,
         updated_at = CURRENT_TIMESTAMP
     WHERE user_id = $1
     RETURNING failed_login_attempts, locked_until, account_lock_type`,
    params,
    { isWrite: true }
  );

  const updated = result.rows[0];
  const locked = updated && isLockedRow(updated);
  const wasLockedBefore = isLockedRow(prior);
  if (locked && !wasLockedBefore) {
    await notifyAccountLockedByEmail(
      userId,
      username,
      updated?.account_lock_type || LOCK_TYPE_TEMPORARY
    );
  }

  await writeLockoutAudit({
    event: locked ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
    targetUserId: userId,
    targetUsername: username,
    statusCode: locked ? 403 : 401,
    metadata: {
      failedAttempts: updated?.failed_login_attempts ?? null,
      lockType: updated?.account_lock_type ?? null,
    },
    ...auditMeta,
  });

  const failedAttempts = Number(updated?.failed_login_attempts ?? attempts) || 0;
  const maxFailedAttempts = policy.maxFailedAttempts;
  const attemptsRemaining = Math.max(0, maxFailedAttempts - failedAttempts);

  return {
    locked,
    lockType: updated?.account_lock_type ?? null,
    failedAttempts,
    maxFailedAttempts,
    attemptsRemaining,
  };
};

const buildLockoutAttemptStats = (failedLoginAttempts, policy) => {
  const maxFailedAttempts = policy?.maxFailedAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const failed = Number(failedLoginAttempts) || 0;
  const attemptsRemaining = Math.max(0, maxFailedAttempts - failed);
  return { failedAttempts: failed, maxFailedAttempts, attemptsRemaining };
};

const resetFailedLogins = async (userId, { clearLockTypeOnly = false } = {}) => {
  if (clearLockTypeOnly) {
    await query(
      `UPDATE users
       SET locked_until = NULL,
           account_lock_type = NULL,
           updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $1`,
      [userId],
      { isWrite: true }
    );
    return;
  }

  await query(
    `UPDATE users
     SET failed_login_attempts = 0,
         locked_until = NULL,
         account_lock_type = NULL,
         failed_login_window_started_at = NULL,
         updated_at = CURRENT_TIMESTAMP
     WHERE user_id = $1`,
    [userId],
    { isWrite: true }
  );
};

const adminUnlockUser = async (userId, auditMeta = {}) => {
  const userResult = await query(
    `SELECT user_id, user_name, locked_until, account_lock_type, failed_login_attempts,
            user_active_status, password_expired, external_directory_blocked
     FROM users WHERE user_id = $1`,
    [userId]
  );
  const user = userResult.rows[0];
  if (!user) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }

  const lockState = describeLockState(user);
  if (!lockState.locked) {
    const err = new Error('Account is not locked');
    err.status = 400;
    err.code = 'ACCOUNT_NOT_LOCKED';
    throw err;
  }

  const isPermanent = lockState.lockType === LOCK_TYPE_PERMANENT;
  await resetFailedLogins(userId);

  const recoveryMethod = isPermanent ? 'permanent_admin_recovery' : 'temporary_admin_unlock';
  const remainingAuthBlocks = getIndependentLoginBlockReasons(user);

  await writeLockoutAudit({
    event: isPermanent ? 'ACCOUNT_PERMANENT_LOCK_REACTIVATED' : 'ACCOUNT_UNLOCKED_ADMIN',
    targetUserId: userId,
    targetUsername: user.user_name,
    statusCode: 200,
    actorUserId: auditMeta.actorUserId,
    actorUsername: auditMeta.actorUsername,
    metadata: {
      recoveryMethod,
      reason: auditMeta.reason || null,
      outcome: 'success',
      remainingAuthBlocks,
    },
    ...auditMeta,
  });

  return {
    userId,
    unlocked: true,
    lockType: lockState.lockType,
    recoveryMethod,
    remainingAuthBlocks,
  };
};

const adminLockUser = async (userId, auditMeta = {}) => {
  if (await isLdapManagedUserId(userId)) {
    const err = new Error('Account lockout does not apply to LDAP-managed users');
    err.status = 400;
    err.code = 'LOCKOUT_LDAP_USER';
    throw err;
  }
  if (await isUserSuperAdmin(userId)) {
    const err = new Error('Account lockout does not apply to super administrator accounts');
    err.status = 400;
    err.code = 'LOCKOUT_SUPERADMIN';
    throw err;
  }

  const policy = await getAccountLockoutPolicy();
  const requestedType = auditMeta.lockType;
  const lockType =
    requestedType === LOCK_TYPE_PERMANENT || requestedType === LOCK_TYPE_TEMPORARY
      ? requestedType
      : policy.lockoutType === 'permanent'
        ? LOCK_TYPE_PERMANENT
        : LOCK_TYPE_TEMPORARY;

  const userResult = await query(
    `SELECT user_id, user_name, locked_until, account_lock_type FROM users WHERE user_id = $1`,
    [userId]
  );
  const user = userResult.rows[0];
  if (!user) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }

  if (isLockedRow(user)) {
    const err = new Error('Account is already locked');
    err.status = 400;
    err.code = 'ACCOUNT_ALREADY_LOCKED';
    throw err;
  }

  const durationMinutes =
    Number(auditMeta.durationMinutes) > 0
      ? Number(auditMeta.durationMinutes)
      : policy.lockDurationMinutes;

  const maxAttempts = policy.maxFailedAttempts || 1;
  if (lockType === LOCK_TYPE_PERMANENT) {
    await query(
      `UPDATE users
       SET locked_until = 'infinity'::timestamptz,
           account_lock_type = $2,
           failed_login_attempts = GREATEST(failed_login_attempts, $3),
           updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $1`,
      [userId, LOCK_TYPE_PERMANENT, maxAttempts],
      { isWrite: true }
    );
  } else {
    const lockedUntil = new Date(Date.now() + durationMinutes * 60 * 1000).toISOString();
    await query(
      `UPDATE users
       SET locked_until = $2::timestamptz,
           account_lock_type = $3,
           failed_login_attempts = GREATEST(failed_login_attempts, $4),
           updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $1`,
      [userId, lockedUntil, LOCK_TYPE_TEMPORARY, maxAttempts],
      { isWrite: true }
    );
  }

  await notifyAccountLockedByEmail(userId, user.user_name, lockType);

  await writeLockoutAudit({
    event: 'ACCOUNT_LOCKED_ADMIN',
    targetUserId: userId,
    targetUsername: user.user_name,
    statusCode: 200,
    actorUserId: auditMeta.actorUserId,
    actorUsername: auditMeta.actorUsername,
    metadata: {
      lockType,
      reason: auditMeta.reason || null,
      outcome: 'success',
      method: 'admin_manual',
    },
    ...auditMeta,
  });

  return { userId, locked: true, lockType };
};

const logLockoutPolicyDenied = async (auditMeta = {}) => {
  await writeLockoutAudit({
    event: 'LOCKOUT_POLICY_UPDATE_DENIED',
    statusCode: 403,
    actorUserId: auditMeta.actorUserId,
    actorUsername: auditMeta.actorUsername,
    metadata: { outcome: 'denied' },
    ...auditMeta,
  });
};

const updateAccountLockoutPolicy = async (payload) => {
  const current = await getAccountLockoutPolicy();
  const nextLockoutType =
    payload.lockoutType !== undefined
      ? normalizeLockoutType(payload.lockoutType, false)
      : current.lockoutType;

  const next = {
    enabled: payload.enabled !== undefined ? Boolean(payload.enabled) : current.enabled,
    lockoutType: nextLockoutType,
    temporaryEnabled:
      payload.temporaryEnabled !== undefined
        ? Boolean(payload.temporaryEnabled)
        : payload.lockoutType !== undefined
          ? nextLockoutType === 'temporary' || nextLockoutType === 'both'
          : current.temporaryEnabled,
    permanentEnabled:
      payload.permanentEnabled !== undefined
        ? Boolean(payload.permanentEnabled)
        : payload.lockoutType !== undefined
          ? nextLockoutType === 'permanent' || nextLockoutType === 'both'
          : current.permanentEnabled,
    maxFailedAttempts:
      payload.maxFailedAttempts !== undefined
        ? Number(payload.maxFailedAttempts)
        : current.maxFailedAttempts,
    attemptWindowMinutes:
      payload.attemptWindowMinutes !== undefined
        ? Number(payload.attemptWindowMinutes)
        : current.attemptWindowMinutes,
    lockDurationMinutes:
      payload.lockDurationMinutes !== undefined
        ? Number(payload.lockDurationMinutes)
        : current.lockDurationMinutes,
    permanentEscalationAttempts:
      payload.permanentEscalationAttempts !== undefined
        ? Number(payload.permanentEscalationAttempts)
        : current.permanentEscalationAttempts,
    permanentEscalationWindowMinutes:
      payload.permanentEscalationWindowMinutes !== undefined
        ? Number(payload.permanentEscalationWindowMinutes)
        : current.permanentEscalationWindowMinutes,
    manualUnlockOnly:
      payload.manualUnlockOnly !== undefined
        ? Boolean(payload.manualUnlockOnly)
        : current.manualUnlockOnly,
  };

  const normalized = buildPolicyFromMap({
    [SETTING_KEYS.enabled]: String(next.enabled),
    [SETTING_KEYS.lockoutType]: next.lockoutType,
    [SETTING_KEYS.temporaryEnabled]: String(next.temporaryEnabled),
    [SETTING_KEYS.permanentEnabled]: String(next.permanentEnabled),
    [SETTING_KEYS.maxAttempts]: String(next.maxFailedAttempts),
    [SETTING_KEYS.attemptWindowMinutes]: String(next.attemptWindowMinutes),
    [SETTING_KEYS.durationMinutes]: String(next.lockDurationMinutes),
    [SETTING_KEYS.permanentEscalationAttempts]: String(next.permanentEscalationAttempts),
    [SETTING_KEYS.permanentEscalationWindowMinutes]: String(next.permanentEscalationWindowMinutes),
    [SETTING_KEYS.manualOnly]: String(next.lockoutType === 'permanent' && !next.temporaryEnabled),
  });

  const upserts = [
    [SETTING_KEYS.enabled, String(normalized.enabled)],
    [SETTING_KEYS.lockoutType, normalized.lockoutType],
    [SETTING_KEYS.temporaryEnabled, String(normalized.temporaryEnabled)],
    [SETTING_KEYS.permanentEnabled, String(normalized.permanentEnabled)],
    [SETTING_KEYS.maxAttempts, String(normalized.maxFailedAttempts)],
    [SETTING_KEYS.attemptWindowMinutes, String(normalized.attemptWindowMinutes)],
    [SETTING_KEYS.durationMinutes, String(normalized.lockDurationMinutes)],
    [SETTING_KEYS.permanentEscalationAttempts, String(normalized.permanentEscalationAttempts)],
    [SETTING_KEYS.permanentEscalationWindowMinutes, String(normalized.permanentEscalationWindowMinutes)],
    [SETTING_KEYS.manualOnly, String(normalized.manualUnlockOnly)],
  ];

  for (const [name, value] of upserts) {
    await query(
      `INSERT INTO security_settings (setting_name, setting_value)
       VALUES ($1, $2)
       ON CONFLICT (setting_name)
       DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = CURRENT_TIMESTAMP`,
      [name, value],
      { isWrite: true }
    );
  }

  invalidatePolicyCache();
  return normalized;
};

const getUserLockoutState = async (userId) => {
  const result = await query(
    `SELECT user_id, locked_until, account_lock_type, failed_login_attempts
     FROM users WHERE user_id = $1`,
    [userId]
  );
  const row = result.rows[0];
  if (!row) {
    return { found: false, locked: false, lockType: null };
  }
  const cleared = await clearExpiredLockIfNeeded(userId, row);
  const state = describeLockState(cleared);
  return { found: true, ...state };
};

const mapUserLockoutFields = (row, policy = null) => {
  if (isLdapManagedUser(row)) {
    return {
      account_lockout: {
        locked: false,
        lockType: null,
        reason: null,
        lockedUntil: null,
        failedLoginAttempts: 0,
        maxFailedAttempts: policy?.maxFailedAttempts ?? null,
        attemptsRemaining: policy?.maxFailedAttempts ?? null,
        ldapManaged: true,
      },
    };
  }
  const state = describeLockState(row);
  const attemptStats = policy
    ? buildLockoutAttemptStats(row.failed_login_attempts, policy)
    : {
        failedAttempts: row.failed_login_attempts ?? 0,
        maxFailedAttempts: null,
        attemptsRemaining: null,
      };
  return {
    account_lockout: {
      locked: state.locked,
      lockType: state.lockType,
      reason: state.reason,
      lockedUntil: state.lockedUntil || null,
      failedLoginAttempts: attemptStats.failedAttempts,
      maxFailedAttempts: attemptStats.maxFailedAttempts,
      attemptsRemaining: attemptStats.attemptsRemaining,
    },
  };
};

module.exports = {
  getAccountLockoutPolicy,
  updateAccountLockoutPolicy,
  assertUserMayAuthenticate,
  recordFailedPasswordAttempt,
  resetFailedLogins,
  adminUnlockUser,
  adminLockUser,
  isLockedRow,
  isPermanentLockRow,
  invalidatePolicyCache,
  describeLockState,
  getIndependentLoginBlockReasons,
  logLockoutPolicyDenied,
  mapUserLockoutFields,
  buildLockoutAttemptStats,
  getUserLockoutState,
  LOCK_TYPE_PERMANENT,
  LOCK_TYPE_TEMPORARY,
  writeLockoutAudit,
};
