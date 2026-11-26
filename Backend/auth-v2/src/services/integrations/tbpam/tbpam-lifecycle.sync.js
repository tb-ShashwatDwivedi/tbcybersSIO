import * as identityRepo from '../../../repositories/tbpam-identity.repository.js';
import * as queueRepo from '../../../repositories/tbpam-sync-queue.repository.js';
import { internalUpsertUser, internalDeleteUser } from './tbpam-internal.client.js';
import { defaultPamUsername, getTbpamEligibility } from './tbpam-eligibility.js';
import { envFlag } from './tbpam.config.js';
import { tbpamInfo, tbpamWarn } from './tbpam-sync-logger.js';
import { recordAudit } from '../../audit.service.js';

function syncOn(action) {
  if (action === 'register') return envFlag('TBPAM_SYNC_ON_REGISTER', true);
  if (action === 'update') return envFlag('TBPAM_SYNC_ON_UPDATE', true);
  if (action === 'delete') return envFlag('TBPAM_SYNC_ON_DELETE', true);
  return true;
}

async function upsertLifecycle({ tenantId, user, password, email, disabled, actionKey, req }) {
  const pamUsername = defaultPamUsername(user);

  if (!syncOn(actionKey)) {
    tbpamInfo('Lifecycle sync disabled by env', { actionKey, userId: user.id });
    return { synced: false, reason: 'disabled' };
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
    tbpamWarn('Lifecycle sync skipped — eligibility', {
      actionKey,
      tenantId,
      userId: user.id,
      reason: elig.reason,
    });
    return { synced: false, reason: 'not_applicable' };
  }

  tbpamInfo('Lifecycle upsert start', { actionKey, tenantId, userId: user.id, pamUsername });

  await identityRepo.upsertIdentity({
    tenantId,
    userId: user.id,
    pamUsername,
    syncStatus: 'pending',
  });

  const payload = {
    username: pamUsername,
    password,
    email: email || user.email,
    disabled: Boolean(disabled),
  };

  try {
    const response = await internalUpsertUser(payload);
    if (response.status >= 200 && response.status < 300) {
      await identityRepo.patchIdentityStatus(tenantId, user.id, {
        syncStatus: 'synced',
        lastUpsertAt: new Date(),
        lastError: null,
      });
      tbpamInfo('Lifecycle upsert succeeded', {
        actionKey,
        userId: user.id,
        pamUsername,
        httpStatus: response.status,
      });
      if (req) {
        await recordAudit({
          tenantId,
          eventType: 'PAM_USER_UPSERTED',
          actorUserId: req.user?.id,
          targetUserId: user.id,
          resourceCode: 'tbpam',
          actionCode: actionKey,
        }, req);
      }
      return { synced: true };
    }

    const err = `upsert HTTP ${response.status}: ${response.data?.message || 'unknown'}`;
    await identityRepo.patchIdentityStatus(tenantId, user.id, {
      syncStatus: 'failed',
      lastError: err,
    });
    tbpamWarn('Lifecycle upsert API error', {
      actionKey,
      userId: user.id,
      pamUsername,
      httpStatus: response.status,
      responseMessage: response.data?.message,
    });
    await queueRepo.enqueueJob(
      actionKey === 'update' ? 'tbpam_update_user_password' : 'tbpam_create_user',
      { ...payload, tenantId, userId: user.id }
    );
    tbpamInfo('Lifecycle job enqueued for retry', { actionKey, userId: user.id, pamUsername });
    return { synced: false, reason: 'api_error' };
  } catch (error) {
    tbpamWarn('Lifecycle upsert exception', { actionKey, userId: user.id, message: error.message });
    await identityRepo.patchIdentityStatus(tenantId, user.id, {
      syncStatus: 'failed',
      lastError: error.message,
    });
    await queueRepo.enqueueJob(
      actionKey === 'update' ? 'tbpam_update_user_password' : 'tbpam_create_user',
      { ...payload, tenantId, userId: user.id }
    );
    return { synced: false, reason: 'exception' };
  }
}

export async function syncUserCreated(ctx) {
  const { tenantId, user, password, email, skipPamSync, req } = ctx;
  if (skipPamSync || !password) {
    tbpamInfo('Create sync skipped', { userId: user?.id, skipPamSync, hasPassword: Boolean(password) });
    return { synced: false, reason: 'skipped' };
  }
  return upsertLifecycle({
    tenantId,
    user,
    password,
    email,
    disabled: false,
    actionKey: 'register',
    req,
  });
}

export async function syncUserPasswordChanged(ctx) {
  const { tenantId, user, password, skipPamSync, req } = ctx;
  if (skipPamSync || !password) {
    return { synced: false, reason: 'skipped' };
  }
  return upsertLifecycle({
    tenantId,
    user,
    password,
    email: user.email,
    disabled: false,
    actionKey: 'update',
    req,
  });
}

export async function syncUserRemoved({ tenantId, user, skipPamSync, req }) {
  if (skipPamSync) return { synced: false, reason: 'skipped' };

  const elig = await getTbpamEligibility(tenantId);
  if (!elig.ok) {
    tbpamWarn('Delete sync skipped — eligibility', { tenantId, userId: user.id, reason: elig.reason });
    return { synced: false, reason: 'not_applicable' };
  }

  const pamUsername = defaultPamUsername(user);
  const queuePayload = { username: pamUsername, tenantId, userId: user.id };

  tbpamInfo('Lifecycle delete start', { tenantId, userId: user.id, pamUsername });

  try {
    const response = await internalDeleteUser({ username: pamUsername });
    if (response.status >= 200 && response.status < 300) {
      await identityRepo.patchIdentityStatus(tenantId, user.id, { syncStatus: 'disabled', lastError: null });
      tbpamInfo('Lifecycle delete succeeded', { userId: user.id, pamUsername, httpStatus: response.status });
      return { synced: true };
    }
    tbpamWarn('Lifecycle delete API error', {
      userId: user.id,
      httpStatus: response.status,
      responseMessage: response.data?.message,
    });
    await queueRepo.enqueueJob('tbpam_delete_user', queuePayload);
    return { synced: false };
  } catch (error) {
    tbpamWarn('Lifecycle delete exception', { userId: user.id, message: error.message });
    await identityRepo.patchIdentityStatus(tenantId, user.id, {
      syncStatus: 'failed',
      lastError: error.message,
    });
    await queueRepo.enqueueJob('tbpam_delete_user', queuePayload);
    return { synced: false };
  }
}