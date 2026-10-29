const { query } = require('../database/db');
const logger = require('../utils/logger');
const { isLdapManagedUser, isLdapManagedUserId } = require('./userAuthSource');

const DEFAULT_VALIDITY_DAYS = 90;
const REMINDER_WINDOW_DAYS = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const SETTING_KEYS = {
  enabled: 'password_expiration_enabled',
  validityDays: 'password_validity_days',
};

let policyCache = { policy: null, fetchedAt: 0 };
const POLICY_CACHE_MS = 30_000;

const parseBool = (value, defaultValue = false) => {
  if (value === undefined || value === null || value === '') return defaultValue;
  const s = String(value).trim().toLowerCase();
  if (['false', '0', 'no', 'off'].includes(s)) return false;
  return true;
};

const buildPolicyFromMap = (map) => {
  let validityDays = Number(map[SETTING_KEYS.validityDays] ?? DEFAULT_VALIDITY_DAYS);
  if (!Number.isFinite(validityDays) || validityDays < 1) {
    validityDays = DEFAULT_VALIDITY_DAYS;
  }
  validityDays = Math.min(Math.floor(validityDays), 3650);

  return {
    enabled: parseBool(map[SETTING_KEYS.enabled], false),
    validityDays,
    reminderWindowDays: REMINDER_WINDOW_DAYS,
  };
};

const invalidatePolicyCache = () => {
  policyCache = { policy: null, fetchedAt: 0 };
};

const getPasswordExpirationPolicy = async () => {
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

const updatePasswordExpirationPolicy = async (payload) => {
  const current = await getPasswordExpirationPolicy();
  const next = {
    enabled: payload.enabled !== undefined ? Boolean(payload.enabled) : current.enabled,
    validityDays:
      payload.validityDays !== undefined
        ? Number(payload.validityDays)
        : current.validityDays,
  };
  const normalized = buildPolicyFromMap({
    [SETTING_KEYS.enabled]: String(next.enabled),
    [SETTING_KEYS.validityDays]: String(next.validityDays),
  });

  for (const [name, value] of [
    [SETTING_KEYS.enabled, String(normalized.enabled)],
    [SETTING_KEYS.validityDays, String(normalized.validityDays)],
  ]) {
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

const isUserSuperAdmin = async (userId) => {
  const result = await query(
    `SELECT 1
     FROM user_roles ur
     INNER JOIN roles r ON ur.role_id = r.role_id
     WHERE ur.user_id = $1 AND LOWER(r.role_name) = 'super_admin'
     LIMIT 1`,
    [userId]
  );
  return result.rowCount > 0;
};

const resolvePasswordChangedAt = (user) => {
  if (user.password_changed_at) {
    return new Date(user.password_changed_at);
  }
  if (user.created_at) {
    return new Date(user.created_at);
  }
  return new Date();
};

const getPasswordExpiryDate = (user, policy) => {
  const changedAt = resolvePasswordChangedAt(user);
  const expiresAt = new Date(changedAt.getTime() + policy.validityDays * MS_PER_DAY);
  return expiresAt;
};

const evaluatePasswordExpiration = async (user) => {
  if (!user?.user_id) {
    return { applies: false, expired: false };
  }
  if (await isLdapManagedUserId(user.user_id, user)) {
    return { applies: false, expired: false, ldapManaged: true };
  }
  if (await isUserSuperAdmin(user.user_id)) {
    return { applies: false, expired: false, exempt: true };
  }

  const policy = await getPasswordExpirationPolicy();
  if (!policy.enabled) {
    return { applies: false, expired: false, policy };
  }

  let userForExpiry = user;
  if (!user.password_changed_at && !user.created_at) {
    const rowResult = await query(
      `SELECT password_changed_at, created_at FROM users WHERE user_id = $1 LIMIT 1`,
      [user.user_id]
    );
    if (rowResult.rows[0]) {
      userForExpiry = { ...user, ...rowResult.rows[0] };
    }
  }

  const expiresAt = getPasswordExpiryDate(userForExpiry, policy);
  const now = Date.now();
  const expired = now >= expiresAt.getTime();
  const daysUntilExpiry = Math.ceil((expiresAt.getTime() - now) / MS_PER_DAY);

  return {
    applies: true,
    expired,
    expiresAt,
    daysUntilExpiry,
    policy,
  };
};

const markPasswordChanged = async (userId) => {
  await query(
    `UPDATE users
     SET password_changed_at = CURRENT_TIMESTAMP,
         password_expired = false,
         password_expiry_reminder_sent_on = NULL,
         updated_at = CURRENT_TIMESTAMP
     WHERE user_id = $1`,
    [userId],
    { isWrite: true }
  );
};

const syncPasswordExpiredFlag = async (userId, expired) => {
  await query(
    `UPDATE users SET password_expired = $2, updated_at = CURRENT_TIMESTAMP WHERE user_id = $1`,
    [userId, Boolean(expired)],
    { isWrite: true }
  );
};

const listUsersForExpiryReminders = async () => {
  const policy = await getPasswordExpirationPolicy();
  if (!policy.enabled) {
    return [];
  }

  const result = await query(
    `SELECT u.user_id, u.user_name, u.user_email, u.password_changed_at, u.created_at,
            u.password_expiry_reminder_sent_on
     FROM users u
     WHERE u.is_deleted = false
       AND u.user_active_status = true
       AND u.user_email IS NOT NULL
       AND COALESCE(TRIM(u.ldap_provider_id), '') = ''
       AND COALESCE(TRIM(u.ldap_dn), '') = ''
       AND NOT EXISTS (
         SELECT 1 FROM user_roles ur
         INNER JOIN roles r ON ur.role_id = r.role_id
         WHERE ur.user_id = u.user_id AND LOWER(r.role_name) = 'super_admin'
       )`
  );

  const today = new Date().toISOString().slice(0, 10);
  const due = [];

  for (const row of result.rows) {
    const expiresAt = getPasswordExpiryDate(row, policy);
    const daysUntilExpiry = Math.ceil((expiresAt.getTime() - Date.now()) / MS_PER_DAY);
    if (daysUntilExpiry < 1 || daysUntilExpiry > policy.reminderWindowDays) {
      continue;
    }
    const lastSent = row.password_expiry_reminder_sent_on
      ? String(row.password_expiry_reminder_sent_on).slice(0, 10)
      : null;
    if (lastSent === today) {
      continue;
    }
    due.push({
      userId: row.user_id,
      username: row.user_name,
      email: row.user_email,
      daysUntilExpiry,
      expiresAt,
    });
  }

  return due;
};

const markReminderSentToday = async (userId) => {
  await query(
    `UPDATE users
     SET password_expiry_reminder_sent_on = CURRENT_DATE,
         updated_at = CURRENT_TIMESTAMP
     WHERE user_id = $1`,
    [userId],
    { isWrite: true }
  );
};

module.exports = {
  getPasswordExpirationPolicy,
  updatePasswordExpirationPolicy,
  invalidatePolicyCache,
  isUserSuperAdmin,
  evaluatePasswordExpiration,
  markPasswordChanged,
  syncPasswordExpiredFlag,
  getPasswordExpiryDate,
  listUsersForExpiryReminders,
  markReminderSentToday,
  REMINDER_WINDOW_DAYS,
};
