import * as identityRepo from '../../../repositories/tbpam-identity.repository.js';
import { getAuthToken, buildPamLoginPayload, normalizeClientIp, extractPamAuthToken } from './tbpam-http.client.js';
import { internalUpsertUser } from './tbpam-internal.client.js';
import { defaultPamUsername, getTbpamEligibility } from './tbpam-eligibility.js';
import { envFlag } from './tbpam.config.js';
import { recordAudit } from '../../audit.service.js';
import { tbpamInfo, tbpamWarn } from './tbpam-sync-logger.js';

function tokenFailureReason(tbpamresponse) {
  if (!tbpamresponse) return 'getAuthToken: no response (network or tbPAM down)';
  const msg = tbpamresponse?.message || tbpamresponse?.error || tbpamresponse?.data?.message;
  const status = tbpamresponse?.status;
  if (msg) return `getAuthToken failed: ${msg}`;
  if (status) return `getAuthToken failed: HTTP status ${status}`;
  return 'getAuthToken failed';
}

async function tryGetToken(pamUsername, password, guacTotp, clientIp) {
  return getAuthToken({ username: pamUsername, password, guacTotp, clientIp });
}

export async function enrichLoginWithPam({ tenant, user, password, guacTotp, req }) {
  const empty = { tbpamToken: null, tbpamresponse: null };
  const tenantId = tenant.id;
  const pamUsername = defaultPamUsername(user);

  tbpamInfo('Login PAM enrichment start', {
    tenantId,
    userId: user.id,
    pamUsername,
    hasPassword: Boolean(password),
  });

  if (!password) {
    tbpamWarn('Login PAM skipped — no password in session path', { userId: user.id });
    return empty;
  }

  const elig = await getTbpamEligibility(tenantId);
  if (!elig.ok) {
    await identityRepo.upsertIdentity({
      tenantId,
      userId: user.id,
      pamUsername,
      syncStatus: 'not_applicable',
      lastError: elig.reason,
    });
    tbpamWarn('Login PAM skipped — eligibility', { tenantId, userId: user.id, reason: elig.reason });
    return empty;
  }

  await identityRepo.upsertIdentity({ tenantId, userId: user.id, pamUsername, syncStatus: 'pending' });

  const clientIp = normalizeClientIp(req);
  if (!clientIp) {
    const err = 'getAuthToken requires client IP (X-Forwarded-For)';
    await identityRepo.patchIdentityStatus(tenantId, user.id, { lastError: err });
    tbpamWarn(err, { userId: user.id });
    return empty;
  }

  let tbpamresponse = await tryGetToken(pamUsername, password, guacTotp, clientIp);
  let authToken = extractPamAuthToken(tbpamresponse);

  if (authToken) {
    tbpamInfo('getAuthToken succeeded', { userId: user.id, pamUsername });
  } else if (envFlag('TBPAM_SYNC_ON_LOGIN', true)) {
    tbpamInfo('Login heal: attempting internal upsert before retry token', { userId: user.id, pamUsername });
    try {
      const heal = await internalUpsertUser({
        username: pamUsername,
        password,
        email: user.email,
        disabled: false,
      });
      if (heal.status >= 200 && heal.status < 300) {
        tbpamInfo('Login heal upsert succeeded', { userId: user.id, pamUsername, httpStatus: heal.status });
        await identityRepo.patchIdentityStatus(tenantId, user.id, {
          lastUpsertAt: new Date(),
          lastError: null,
        });
        tbpamresponse = await tryGetToken(pamUsername, password, guacTotp, clientIp);
        authToken = extractPamAuthToken(tbpamresponse);
      } else {
        const err = `login heal upsert HTTP ${heal.status}`;
        await identityRepo.patchIdentityStatus(tenantId, user.id, { lastError: err });
        tbpamWarn('Login heal upsert non-success', {
          userId: user.id,
          pamUsername,
          httpStatus: heal.status,
          responseMessage: heal.data?.message,
        });
      }
    } catch (e) {
      await identityRepo.patchIdentityStatus(tenantId, user.id, { lastError: e.message });
      tbpamWarn('Login heal upsert exception', { userId: user.id, message: e.message });
    }
  }

  if (authToken) {
    await identityRepo.patchIdentityStatus(tenantId, user.id, {
      syncStatus: 'synced',
      lastTokenAt: new Date(),
      lastError: null,
    });
    await recordAudit({
      tenantId,
      eventType: 'PAM_TOKEN_ISSUED',
      actorUserId: user.id,
      resourceCode: 'tbpam',
      actionCode: 'login_token',
    }, req);
    tbpamInfo('Login PAM complete — synced', { userId: user.id, pamUsername });
    return buildPamLoginPayload(tbpamresponse);
  }

  const failReason = tokenFailureReason(tbpamresponse);
  await identityRepo.patchIdentityStatus(tenantId, user.id, {
    syncStatus: 'failed',
    lastError: failReason,
  });
  await recordAudit({
    tenantId,
    eventType: 'PAM_TOKEN_FAILED',
    actorUserId: user.id,
    reason: failReason,
    resourceCode: 'tbpam',
    actionCode: 'login_token',
  }, req);
  tbpamWarn('Login PAM failed', { userId: user.id, pamUsername, reason: failReason });
  return empty;
}