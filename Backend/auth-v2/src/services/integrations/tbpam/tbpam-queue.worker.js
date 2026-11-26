import * as queueRepo from '../../../repositories/tbpam-sync-queue.repository.js';
import * as identityRepo from '../../../repositories/tbpam-identity.repository.js';
import { internalUpsertUser, internalDeleteUser } from './tbpam-internal.client.js';
import { isTbpamPeerConfigured } from './tbpam.config.js';
import { env } from '../../../config/env.js';
import { tbpamInfo, tbpamWarn, tbpamError } from './tbpam-sync-logger.js';
import { logTbpamSyncBacklog, annotateStalePendingBackfill } from './tbpam-backlog.js';

async function executeJob(job) {
  if (!isTbpamPeerConfigured()) throw new Error('TBPAM peer is not configured');

  const payload = job.payload || {};
  let response;

  tbpamInfo('Queue job executing', {
    jobId: job.id,
    action: job.action,
    attempt: (job.attempt_count || 0) + 1,
    username: payload.username,
    userId: payload.userId,
  });

  if (job.action === 'tbpam_create_user' || job.action === 'tbpam_update_user_password') {
    if (!payload.password) {
      throw new Error('Queue job missing password; defer until login');
    }
    response = await internalUpsertUser({
      username: payload.username,
      password: payload.password,
      email: payload.email,
      disabled: payload.disabled,
    });
  } else if (job.action === 'tbpam_delete_user') {
    response = await internalDeleteUser({ username: payload.username });
  } else {
    throw new Error(`Unsupported action: ${job.action}`);
  }

  if (response.status < 200 || response.status >= 300) {
    throw new Error(`TBPAM sync failed with status ${response.status}: ${response.data?.message || ''}`);
  }

  if (payload.tenantId && payload.userId) {
    await identityRepo.patchIdentityStatus(payload.tenantId, payload.userId, {
      syncStatus: 'synced',
      lastUpsertAt: new Date(),
      lastError: null,
    });
  }

  tbpamInfo('Queue job succeeded', { jobId: job.id, action: job.action, username: payload.username });
}

async function processPendingJobs() {
  const jobs = await queueRepo.fetchPendingJobs(50);
  if (jobs.length) {
    tbpamInfo('Queue poll', { pendingJobs: jobs.length });
  }
  for (const job of jobs) {
    const attemptCount = (job.attempt_count || 0) + 1;
    try {
      await executeJob(job);
      await queueRepo.markJobCompleted(job.id);
    } catch (error) {
      if (String(error.message).includes('missing password')) {
        tbpamWarn('Queue job waiting for password (user must log in)', {
          jobId: job.id,
          action: job.action,
          username: job.payload?.username,
        });
        await queueRepo.markJobFailed(job.id, attemptCount, error.message, 999);
        continue;
      }
      tbpamWarn('Queue job failed', {
        id: job.id,
        action: job.action,
        attempt: attemptCount,
        error: error.message,
      });
      await queueRepo.markJobFailed(job.id, attemptCount, error.message, env.tbpamSyncMaxAttempts);
    }
  }
}

let intervalId = null;
let backlogTick = 0;

async function onWorkerTick() {
  await processPendingJobs();
  backlogTick += 1;
  // Every ~10 min at default 60s poll
  if (backlogTick % 10 === 0) {
    await logTbpamSyncBacklog({ reason: 'periodic' });
  }
}

export function startTbpamSyncWorker() {
  if (!isTbpamPeerConfigured()) {
    tbpamWarn('Worker start aborted — TBPAM_SERVICE_URL missing');
    return;
  }
  if (intervalId) return;
  const ms = env.tbpamSyncPollMs;

  annotateStalePendingBackfill()
    .then(() => logTbpamSyncBacklog({ reason: 'worker_start' }))
  .catch((e) => tbpamError('Backlog annotation failed', { message: e.message }));

  intervalId = setInterval(() => {
    onWorkerTick().catch((e) => tbpamError('Worker tick error', { error: e.message }));
  }, ms);
  onWorkerTick().catch((e) => tbpamError('Worker initial tick error', { error: e.message }));

  tbpamInfo('Sync worker started', {
    pollMs: ms,
    logsPath: env.logDir,
    tables: 'tbpam_identities, tbpam_sync_queue, audit_logs (event types PAM_*)',
  });
}