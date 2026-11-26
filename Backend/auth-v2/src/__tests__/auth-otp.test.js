import { jest } from '@jest/globals';

const findByEmail = jest.fn();
const findById = jest.fn();
const findBySlug = jest.fn();
const upsertEmailOtpChallenge = jest.fn();
const findActiveChallenge = jest.fn();
const consumeChallenge = jest.fn();
const incrementChallengeAttempts = jest.fn();
const sendLoginOtpEmail = jest.fn();
const issueAuthTokens = jest.fn();
const recordAudit = jest.fn();

jest.unstable_mockModule('../repositories/user.repository.js', () => ({
  findByEmail,
}));
jest.unstable_mockModule('../repositories/tenant.repository.js', () => ({
  findById,
  findBySlug,
}));
jest.unstable_mockModule('../repositories/mfa-challenge.repository.js', () => ({
  upsertEmailOtpChallenge,
  findActiveChallenge,
  consumeChallenge,
  incrementChallengeAttempts,
}));
jest.unstable_mockModule('../lib/notification-engine-client.js', () => ({
  sendLoginOtpEmail,
}));
jest.unstable_mockModule('../services/auth/session-issue.js', () => ({
  issueAuthTokens,
}));
jest.unstable_mockModule('../services/audit.service.js', () => ({
  recordAudit,
}));
jest.unstable_mockModule('../config/env.js', () => ({
  env: { otpTtlSeconds: 600, otpLength: 6 },
}));
jest.unstable_mockModule('../lib/tokens.js', () => ({
  hashToken: (v) => `hash-${v}`,
}));

const { requestEmailOtp, verifyEmailOtp } = await import('../services/auth/otp.service.js');
const { ValidationError, UnauthorizedError } = await import('../lib/app-error.js');

describe('auth email otp', () => {
  const req = { ip: '127.0.0.1', headers: {} };

  beforeEach(async () => {
    jest.clearAllMocks();
    findBySlug.mockResolvedValue({ id: 'platform-tenant' });
    const { resetPlatformTenantIdCache } = await import('../lib/auth-failure-audit.js');
    resetPlatformTenantIdCache();
    recordAudit.mockResolvedValue(undefined);
    sendLoginOtpEmail.mockResolvedValue({ success: true });
    issueAuthTokens.mockResolvedValue({ accessToken: 'jwt', refreshToken: 'r', expiresIn: 900 });
  });

  test('request requires valid email', async () => {
    await expect(requestEmailOtp({}, req)).rejects.toBeInstanceOf(ValidationError);
  });

  test('request omits challengeId when user missing', async () => {
    findByEmail.mockResolvedValue(null);
    const result = await requestEmailOtp({ email: 'nope@x.co' }, req);
    expect(result.challengeId).toBeUndefined();
    expect(sendLoginOtpEmail).not.toHaveBeenCalled();
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'platform-tenant',
        eventType: 'AUTHENTICATION_FAILURE',
        actionCode: 'otp_request',
        contextSnapshot: { actorEmail: 'nope@x.co' },
      }),
      req
    );
  });

  test('request sends email for active user', async () => {
    findByEmail.mockResolvedValue({ id: 'u1', tenant_id: 't1', status: 'active' });
    findById.mockResolvedValue({ id: 't1', status: 'active' });
    upsertEmailOtpChallenge.mockResolvedValue({ id: 'ch-1' });

    const result = await requestEmailOtp({ email: 'a@b.co' }, req);

    expect(upsertEmailOtpChallenge).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u1' })
    );
    expect(sendLoginOtpEmail).toHaveBeenCalled();
    expect(result.challengeId).toBe('ch-1');
  });

  test('verify rejects bad otp', async () => {
    findByEmail.mockResolvedValue({ id: 'u1', tenant_id: 't1', status: 'active' });
    findById.mockResolvedValue({ id: 't1', status: 'active' });
    findActiveChallenge.mockResolvedValue({
      id: 'ch-1',
      otp_hash: 'hash-999999',
      attempt_count: 0,
    });

    await expect(
      verifyEmailOtp({ email: 'a@b.co', otp: '123456', challengeId: 'ch-1' }, req)
    ).rejects.toBeInstanceOf(UnauthorizedError);
    expect(incrementChallengeAttempts).toHaveBeenCalledWith('ch-1');
  });

  test('verify issues tokens on match', async () => {
    findByEmail.mockResolvedValue({
      id: 'u1',
      tenant_id: 't1',
      username: 'admin',
      status: 'active',
    });
    findById.mockResolvedValue({ id: 't1', status: 'active' });
    findActiveChallenge.mockResolvedValue({
      id: 'ch-1',
      otp_hash: 'hash-123456',
      attempt_count: 0,
    });

    const result = await verifyEmailOtp(
      { email: 'a@b.co', otp: '123456', challengeId: 'ch-1' },
      req
    );

    expect(consumeChallenge).toHaveBeenCalledWith('ch-1');
    expect(issueAuthTokens).toHaveBeenCalled();
    expect(result.accessToken).toBe('jwt');
  });
});
