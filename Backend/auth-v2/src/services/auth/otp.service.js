import crypto from 'crypto';
import * as userRepo from '../../repositories/user.repository.js';
import * as tenantRepo from '../../repositories/tenant.repository.js';
import * as mfaChallengeRepo from '../../repositories/mfa-challenge.repository.js';
import { parseEmailForAuth } from '../../lib/email.js';
import { hashToken } from '../../lib/tokens.js';
import { env } from '../../config/env.js';
import { UnauthorizedError, ValidationError } from '../../lib/app-error.js';
import { recordAudit } from '../audit.service.js';
import { recordAuthFailureAudit } from '../../lib/auth-failure-audit.js';
import { sendLoginOtpEmail } from '../../lib/notification-engine-client.js';
import { issueAuthTokens } from './session-issue.js';

const MAX_OTP_ATTEMPTS = 5;

function generateOtpCode() {
  const max = 10 ** env.otpLength;
  const n = crypto.randomInt(0, max);
  return String(n).padStart(env.otpLength, '0');
}

async function resolveActiveUserByEmail(email, req, actionCode = 'otp_request') {
  const user = await userRepo.findByEmail(email);
  if (!user || user.status !== 'active') {
    await recordAuthFailureAudit(req, {
      actionCode,
      reason: 'User not found or inactive',
      normalizedEmail: email,
      user: user ?? undefined,
    });
    return null;
  }

  const tenant = await tenantRepo.findById(user.tenant_id);
  if (!tenant || tenant.status !== 'active') {
    await recordAuthFailureAudit(req, {
      actionCode,
      reason: 'Tenant missing or inactive',
      normalizedEmail: email,
      user,
      tenantId: tenant?.id ?? user.tenant_id,
    });
    return null;
  }

  return { user, tenant };
}

export async function requestEmailOtp(body, req) {
  const { email } = body ?? {};
  if (!email) {
    throw new ValidationError('email is required');
  }

  const normalizedEmail = parseEmailForAuth(email);
  if (!normalizedEmail) {
    throw new ValidationError('email is invalid');
  }

  const resolved = await resolveActiveUserByEmail(normalizedEmail, req);
  if (!resolved) {
    return {
      message: 'If the account exists, a login code was sent to the email address',
    };
  }

  const { user } = resolved;
  const code = generateOtpCode();
  const otpHash = hashToken(code);
  const expiresAt = new Date(Date.now() + env.otpTtlSeconds * 1000);

  const challenge = await mfaChallengeRepo.upsertEmailOtpChallenge({
    userId: user.id,
    otpHash,
    expiresAt,
  });

  const ttlMinutes = Math.max(1, Math.ceil(env.otpTtlSeconds / 60));
  await sendLoginOtpEmail({ to: normalizedEmail, code, ttlMinutes });

  await recordAudit({
    tenantId: resolved.tenant.id,
    eventType: 'OTP_REQUESTED',
    actorUserId: user.id,
    resourceCode: 'auth',
    actionCode: 'otp_request',
  }, req);

  return {
    message: 'If the account exists, a login code was sent to the email address',
    challengeId: challenge.id,
    expiresIn: env.otpTtlSeconds,
  };
}

export async function verifyEmailOtp(body, req) {
  const { email, otp, challengeId } = body ?? {};
  if (!email || !otp || !challengeId) {
    throw new ValidationError('email, otp, and challengeId are required');
  }

  const normalizedEmail = parseEmailForAuth(email);
  if (!normalizedEmail) {
    throw new ValidationError('email is invalid');
  }

  const digitsOnly = String(otp).trim().replace(/\s/g, '');
  if (!/^\d+$/.test(digitsOnly) || digitsOnly.length > env.otpLength) {
    throw new ValidationError('otp is invalid');
  }
  const otpString = digitsOnly.padStart(env.otpLength, '0');

  const resolved = await resolveActiveUserByEmail(normalizedEmail, req, 'otp_verify');
  if (!resolved) {
    throw new UnauthorizedError('Invalid or expired login code');
  }

  const { user, tenant } = resolved;
  const challenge = await mfaChallengeRepo.findActiveChallenge(challengeId, user.id);
  if (!challenge) {
    throw new UnauthorizedError('Invalid or expired login code');
  }

  if (challenge.attempt_count >= MAX_OTP_ATTEMPTS) {
    throw new UnauthorizedError('Too many attempts; request a new code');
  }

  const otpHash = hashToken(otpString);
  const stored = Buffer.from(challenge.otp_hash, 'utf8');
  const candidate = Buffer.from(otpHash, 'utf8');
  const match =
    stored.length === candidate.length && crypto.timingSafeEqual(stored, candidate);

  if (!match) {
    await mfaChallengeRepo.incrementChallengeAttempts(challenge.id);
    await recordAudit({
      tenantId: tenant.id,
      eventType: 'AUTHENTICATION_FAILURE',
      actorUserId: user.id,
      reason: 'Invalid OTP',
      resourceCode: 'auth',
      actionCode: 'otp_verify',
    }, req);
    throw new UnauthorizedError('Invalid or expired login code');
  }

  await mfaChallengeRepo.consumeChallenge(challenge.id);

  return issueAuthTokens({
    user,
    tenant,
    req,
    authProviderType: 'local',
  });
}
