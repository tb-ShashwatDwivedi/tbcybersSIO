import crypto from 'crypto';
import * as userRepo from '../../repositories/user.repository.js';
import * as credentialRepo from '../../repositories/credential.repository.js';
import * as tenantRepo from '../../repositories/tenant.repository.js';
import * as passwordResetRepo from '../../repositories/password-reset.repository.js';
import { parseEmailForAuth } from '../../lib/email.js';
import { hashToken, generateOpaqueToken } from '../../lib/tokens.js';
import { env } from '../../config/env.js';
import { ValidationError } from '../../lib/app-error.js';
import { recordAudit } from '../audit.service.js';
import { sendPasswordResetEmail } from '../../lib/notification-engine-client.js';
import { applyLocalUserPassword } from '../password-enforcement.service.js';

const GENERIC_MESSAGE =
  'If the account exists, a password reset link was sent to the email address';

export async function requestPasswordReset(body, req) {
  const email = parseEmailForAuth(body?.email);
  if (!email) throw new ValidationError('email is invalid');

  const user = await userRepo.findByEmail(email);
  if (
    user &&
    user.status === 'active' &&
    user.identity_source === 'local' &&
    (await credentialRepo.findByUserId(user.id))
  ) {
    const tenant = await tenantRepo.findById(user.tenant_id);
    if (tenant?.status === 'active') {
      const opaque = generateOpaqueToken();
      const tokenHash = hashToken(opaque);
      const expiresAt = new Date(Date.now() + env.passwordResetTtlSeconds * 1000);
      await passwordResetRepo.createToken(user.id, tokenHash, expiresAt);

      const baseUrl = String(req.headers.origin || env.corsOrigin || '').replace(/\/$/, '');
      const resetUrl = baseUrl
        ? `${baseUrl}/reset-password?token=${encodeURIComponent(opaque)}`
        : opaque;

      try {
        await sendPasswordResetEmail({
          to: user.email,
          resetUrl,
          ttlMinutes: Math.ceil(env.passwordResetTtlSeconds / 60),
        });
      } catch {
        /* still audit; do not leak delivery failure */
      }

      await recordAudit({
        tenantId: user.tenant_id,
        eventType: 'PASSWORD_RESET_REQUESTED',
        actorUserId: user.id,
        targetUserId: user.id,
        resourceCode: 'auth',
        actionCode: 'password_reset_request',
      }, req);
    }
  }

  return { message: GENERIC_MESSAGE };
}

export async function confirmPasswordReset(body, req) {
  const token = String(body?.token || '').trim();
  const newPassword = body?.newPassword ?? body?.password;
  if (!token || !newPassword) {
    throw new ValidationError('token and newPassword are required');
  }

  const stored = await passwordResetRepo.findValidByTokenHash(hashToken(token));
  if (!stored) {
    throw new ValidationError('Invalid or expired reset token');
  }

  const user = await userRepo.findByIdGlobal(stored.user_id);
  if (!user || user.status !== 'active' || user.identity_source !== 'local') {
    throw new ValidationError('Invalid or expired reset token');
  }

  const tenant = await tenantRepo.findById(user.tenant_id);
  if (!tenant || tenant.status !== 'active') {
    throw new ValidationError('Invalid or expired reset token');
  }

  await applyLocalUserPassword(user.tenant_id, user, newPassword);
  await passwordResetRepo.markUsed(stored.id);
  await credentialRepo.resetFailedLogins(user.id);

  await recordAudit({
    tenantId: user.tenant_id,
    eventType: 'PASSWORD_RESET_COMPLETED',
    actorUserId: user.id,
    targetUserId: user.id,
    resourceCode: 'auth',
    actionCode: 'password_reset_confirm',
  }, req);

  return { message: 'Password updated successfully' };
}
