import { enrichLoginWithPam } from './tbpam-login.sync.js';
import { syncUserCreated, syncUserPasswordChanged, syncUserRemoved } from './tbpam-lifecycle.sync.js';
import { startTbpamSyncWorker } from './tbpam-queue.worker.js';
import { isTbpamPeerConfigured, resolveTbpamBaseUrl } from './tbpam.config.js';
import { tbpamError, tbpamInfo } from './tbpam-sync-logger.js';

export async function enrichLoginSession(ctx) {
  try {
    if (ctx?.skipPamSync) return { tbpamToken: null, tbpamresponse: null };
    return await enrichLoginWithPam(ctx);
  } catch (err) {
    tbpamError('enrichLoginSession uncaught error', { message: err.message, userId: ctx?.user?.id });
    return { tbpamToken: null, tbpamresponse: null };
  }
}

export async function onUserCreated(ctx) {
  try {
    if (ctx?.skipPamSync) return;
    await syncUserCreated(ctx);
  } catch (err) {
    tbpamError('onUserCreated uncaught error', { message: err.message, userId: ctx?.user?.id });
  }
}

export async function onUserPasswordChanged(ctx) {
  try {
    if (ctx?.skipPamSync) return;
    await syncUserPasswordChanged(ctx);
  } catch (err) {
    tbpamError('onUserPasswordChanged uncaught error', { message: err.message, userId: ctx?.user?.id });
  }
}

export async function onUserRemoved(ctx) {
  try {
    if (ctx?.skipPamSync) return;
    await syncUserRemoved(ctx);
  } catch (err) {
    tbpamError('onUserRemoved uncaught error', { message: err.message, userId: ctx?.user?.id });
  }
}

export function startWorker() {
  if (!isTbpamPeerConfigured()) {
    tbpamInfo('Worker not started — set TBPAM_SERVICE_URL', {});
    return;
  }
  tbpamInfo('Starting tbPAM sync worker', { baseUrl: resolveTbpamBaseUrl() });
  startTbpamSyncWorker();
}

export function peerConfigured() {
  return isTbpamPeerConfigured();
}