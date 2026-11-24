import * as identityRepo from '../../../repositories/tbpam-identity.repository.js';
import * as queueRepo from '../../../repositories/tbpam-sync-queue.repository.js';
import { isTbpamPeerConfigured, resolveTbpamBaseUrl } from './tbpam.config.js';
import { tbpamInfo, tbpamWarn } from './tbpam-sync-logger.js';

const BACKFILL_HINT =
  'Backfill: sync needs user login (password), admin create user, or password reset — hashes cannot be pushed to tbPAM';

/** Log where to look and what clears pending rows (run on worker start / interval). */
export async function logTbpamSyncBacklog({ reason = 'periodic' } = {}) {
  if (!isTbpamPeerConfigured()) {
    tbpamWarn('Sync backlog check skipped — TBPAM_SERVICE_URL not set', { reason });
    return;
  }

  const identityCounts = await identityRepo.countAllBySyncStatus();
  const queueCounts = await queueRepo.countQueueByStatus();
  const pendingIdentities = identityCounts.find((r) => r.sync_status === 'pending')?.n ?? 0;

  tbpamInfo('Sync backlog summary', {
    reason,
    baseUrl: resolveTbpamBaseUrl(),
    identityCounts,
    queueCounts,
    logFiles: 'Backend/auth-v2/logs/app.log and error.log',
    auditResource: 'tbpam',
  });

  if (pendingIdentities > 0) {
    tbpamInfo(BACKFILL_HINT, { pendingIdentities });
    const sample = await identityRepo.listPendingIdentities(15);
    tbpamInfo('Sample pending identities (first 15)', {
      users: sample.map((r) => ({
        pam_username: r.pam_username,
        tenant_id: r.tenant_id,
        user_id: r.user_id,
        last_error: r.last_error,
      })),
    });
  }
}

export async function annotateStalePendingBackfill() {
  const pending = await identityRepo.listPendingIdentities(500);
  const needsHint = pending.filter((r) => !r.last_error);
  if (!needsHint.length) return;
  tbpamInfo('Annotating pending identities with backfill hint', { count: needsHint.length });
  for (const row of needsHint) {
    await identityRepo.patchIdentityStatus(row.tenant_id, row.user_id, {
      lastError: BACKFILL_HINT,
    });
  }
}