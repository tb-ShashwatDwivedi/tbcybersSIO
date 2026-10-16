const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { query } = require('../database/db');
const { validatePasswordComplexity } = require('../utils/passwordPolicy');
const passwordExpiration = require('./passwordExpiration.service');
const accountLockout = require('./accountLockout.service');
const auditLog = require('./auditLog');
const { isLdapManagedUser } = require('./userAuthSource');
const { isUserAdministrator } = require('./userRolePolicy');
const logger = require('../utils/logger');
const { sendPasswordResetOtpEmail } = require('../utils/notification');

const OTP_TTL_MS = 15 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const REQUEST_COOLDOWN_MS = 60 * 1000;
const REQUEST_HOURLY_MAX = 5;

const recentRequests = new Map();

const normalizeIdentifier = (value) => String(value || '').trim().toLowerCase();

const genericSuccess = () => ({
  success: true,
  message:
    'If an account exists for that email, a one-time password has been sent.',
});

const findLocalUserByIdentifier = async (identifier) => {
  const id = normalizeIdentifier(identifier);
  if (!id) return null;

  const result = await query(
    `SELECT user_id, user_name, user_email, password, user_active_status, is_deleted,
            password_changed_at, created_at, ldap_provider_id, ldap_dn
     FROM users
     WHERE is_deleted = false
       AND (LOWER(user_email) = $1 OR LOWER(user_name) = $1)
     LIMIT 1`,
    [id]
  );
  return result.rows[0] || null;
};

const assertForgotPasswordAllowedForLockState = async (user) => {
  const lockState = await accountLockout.getUserLockoutState(user.user_id);
  if (!lockState.locked) return;
  if (await isUserAdministrator(user.user_id)) return;

  const permanent = lockState.lockType === accountLockout.LOCK_TYPE_PERMANENT;
  const err = new Error(
    permanent
      ? 'Your account is permanently locked. Contact an administrator to unlock your account.'
      : 'Your account is locked. Contact an administrator or try again after the lock period ends.'
  );
  err.status = 403;
  err.code = 'RESET_ACCOUNT_LOCKED';
  throw err;
};

const rateLimitRequest = (key) => {
  const now = Date.now();
  const entry = recentRequests.get(key) || { windowStart: now, count: 0, lastAt: 0 };
  if (now - entry.lastAt < REQUEST_COOLDOWN_MS) {
    const err = new Error('Please wait before requesting another code');
    err.status = 429;
    err.code = 'OTP_RATE_LIMITED';
    throw err;
  }
  if (now - entry.windowStart > 60 * 60 * 1000) {
    entry.windowStart = now;
    entry.count = 0;
  }
  entry.count += 1;
  entry.lastAt = now;
  recentRequests.set(key, entry);
  if (entry.count > REQUEST_HOURLY_MAX) {
    const err = new Error('Too many reset requests. Try again later.');
    err.status = 429;
    err.code = 'OTP_RATE_LIMITED';
    throw err;
  }
};

const requestPasswordResetOtp = async (identifier) => {
  const key = normalizeIdentifier(identifier);
  if (!key) {
    const err = new Error('Email or username is required');
    err.status = 400;
    throw err;
  }

  rateLimitRequest(key);

  const user = await findLocalUserByIdentifier(key);
  if (!user || !user.user_active_status) {
    return genericSuccess();
  }

  if (await passwordExpiration.isUserSuperAdmin(user.user_id)) {
    return genericSuccess();
  }

  if (isLdapManagedUser(user)) {
    const err = new Error('Contact IT support to change your password.');
    err.status = 400;
    err.code = 'RESET_LDAP_USER';
    throw err;
  }

  await assertForgotPasswordAllowedForLockState(user);

  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = await bcrypt.hash(otp, 10);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  await query(
    `INSERT INTO password_reset_otps (user_id, otp_hash, expires_at)
     VALUES ($1, $2, $3)`,
    [user.user_id, otpHash, expiresAt.toISOString()],
    { isWrite: true }
  );

  try {
    await sendPasswordResetOtpEmail({
      to: user.user_email,
      username: user.user_name,
      otp,
      expiresMinutes: 15,
    });
  } catch (error) {
    logger.error('Failed to send password reset OTP email', { error: error.message });
    const err = new Error('Unable to send reset email at this time');
    err.status = 503;
    err.code = 'EMAIL_SEND_FAILED';
    throw err;
  }

  return genericSuccess();
};

const confirmPasswordResetOtp = async ({
  identifier,
  otp,
  newPassword,
  hashPasswordFn,
  validatePasswordFn,
}) => {
  const user = await findLocalUserByIdentifier(identifier);
  if (!user) {
    const err = new Error('Invalid or expired reset code');
    err.status = 400;
    err.code = 'INVALID_OTP';
    throw err;
  }

  if (await passwordExpiration.isUserSuperAdmin(user.user_id)) {
    const err = new Error('Password reset is not available for this account');
    err.status = 403;
    err.code = 'RESET_NOT_ALLOWED';
    throw err;
  }

  if (isLdapManagedUser(user)) {
    const err = new Error('Contact IT support to change your password.');
    err.status = 403;
    err.code = 'RESET_NOT_ALLOWED';
    throw err;
  }

  await assertForgotPasswordAllowedForLockState(user);

  const complexityError = validatePasswordComplexity(newPassword);
  if (complexityError) {
    const err = new Error(complexityError);
    err.status = 400;
    throw err;
  }

  if (validatePasswordFn) {
    const policyError = await validatePasswordFn(
      newPassword,
      user.user_name,
      user.user_email,
      []
    );
    if (policyError) {
      const err = new Error(policyError);
      err.status = 400;
      throw err;
    }
  }

  const otpResult = await query(
    `SELECT id, otp_hash, expires_at, attempt_count, consumed_at
     FROM password_reset_otps
     WHERE user_id = $1 AND consumed_at IS NULL
     ORDER BY created_at DESC
     LIMIT 1`,
    [user.user_id]
  );
  const row = otpResult.rows[0];
  if (!row) {
    const err = new Error('Invalid or expired reset code');
    err.status = 400;
    err.code = 'INVALID_OTP';
    throw err;
  }

  if (row.consumed_at || new Date(row.expires_at).getTime() < Date.now()) {
    const err = new Error('Invalid or expired reset code');
    err.status = 400;
    err.code = 'INVALID_OTP';
    throw err;
  }

  if (Number(row.attempt_count) >= OTP_MAX_ATTEMPTS) {
    const err = new Error('Too many invalid attempts. Request a new code.');
    err.status = 400;
    err.code = 'OTP_ATTEMPTS_EXCEEDED';
    throw err;
  }

  const otpOk = await bcrypt.compare(String(otp || '').trim(), row.otp_hash);
  if (!otpOk) {
    await query(
      `UPDATE password_reset_otps SET attempt_count = attempt_count + 1 WHERE id = $1`,
      [row.id],
      { isWrite: true }
    );
    const err = new Error('Invalid or expired reset code');
    err.status = 400;
    err.code = 'INVALID_OTP';
    throw err;
  }

  const hashedPassword = await hashPasswordFn(newPassword);

  await query(
    `UPDATE users SET password = $1, updated_at = CURRENT_TIMESTAMP WHERE user_id = $2`,
    [hashedPassword, user.user_id],
    { isWrite: true }
  );

  await passwordExpiration.markPasswordChanged(user.user_id);

  await query(
    `UPDATE password_reset_otps SET consumed_at = CURRENT_TIMESTAMP WHERE id = $1`,
    [row.id],
    { isWrite: true }
  );

  if (await isUserAdministrator(user.user_id)) {
    await accountLockout.resetFailedLogins(user.user_id);
  }

  if (!(await passwordExpiration.isUserSuperAdmin(user.user_id))) {
    try {
      await auditLog.insertLog({
        userId: user.user_id,
        username: user.user_name,
        serviceName: 'authentication',
        method: 'POST',
        endpoint: '/api/auth/password-reset/confirm',
        statusCode: 200,
        metadata: {
          event: 'PASSWORD_RESET_OTP_SUCCESS',
          administratorSelfService: await isUserAdministrator(user.user_id),
        },
        summary: 'Password reset via OTP succeeded',
      });
    } catch (auditErr) {
      logger.warn('Password reset OTP audit failed', { error: auditErr.message });
    }
  }

  return { success: true, message: 'Password updated successfully' };
};

module.exports = {
  requestPasswordResetOtp,
  confirmPasswordResetOtp,
};
