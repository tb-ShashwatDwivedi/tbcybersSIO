require('../config/loadEnv');
const cron = require('node-cron');
const axios = require('axios');
const https = require('https');
const { query } = require('../database/db');
const logger = require('../utils/logger');

const TBPAM_SYNC_CRON = process.env.TBPAM_SYNC_CRON || '*/1 * * * *';
const MAX_ATTEMPTS = Number.parseInt(process.env.TBPAM_SYNC_MAX_ATTEMPTS || '8', 10);
const MAX_DELAY_MS = Number.parseInt(process.env.TBPAM_SYNC_MAX_DELAY_MS || String(24 * 60 * 60 * 1000), 10);

const resolveTbpamServiceBaseUrl = () => {
  const raw = (process.env.TBPAM_SERVICE_URL || 'https://192.168.0.19:4002').trim();
  if (!raw) return 'https://192.168.0.19:4002';

  if (raw.startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return String(parsed[0]).trim().replace(/\/+$|\s+$/g, '');
      }
    } catch (e) {
      logger.warn('Failed to parse TBPAM_SERVICE_URL JSON array', { error: e.message });
    }
  }

  if (raw.includes(',')) {
    const first = raw.split(',')[0].trim();
    if (first) return first.replace(/\/+$|\s+$/g, '');
  }

  return raw.replace(/\/+$|\s+$/g, '');
};

const getHttpsAgent = (url) => {
  if (typeof url !== 'string' || !url.startsWith('https://')) return undefined;
  return new https.Agent({ rejectUnauthorized: false });
};

const getNextAttemptMs = (attemptCount) => {
  const delay = Math.min(MAX_DELAY_MS, Math.pow(2, attemptCount) * 60 * 1000);
  return delay;
};

const enqueueTbpamSyncJob = async (action, payload) => {
  const validActions = new Set([
    'tbpam_create_user',
    'tbpam_update_user_password',
    'tbpam_delete_user'
  ]);

  if (!validActions.has(action)) {
    throw new Error(`Invalid TBPAM sync action: ${action}`);
  }

  await query(
    `INSERT INTO tbpam_sync_queue (action, payload, attempt_count, next_attempt_at, status, created_at, updated_at)
     VALUES ($1, $2, 0, NOW(), 'pending', NOW(), NOW())`,
    [action, payload],
    { isWrite: true }
  );
};

const markTbpamSyncJobSuccess = async (id) => {
  await query(
    `UPDATE tbpam_sync_queue
     SET status = 'completed', updated_at = NOW()
     WHERE id = $1`,
    [id],
    { isWrite: true }
  );
};

const markTbpamSyncJobFailure = async (id, attemptCount, errorMessage) => {
  const nextAttemptMs = getNextAttemptMs(attemptCount);
  const nextAttemptAt = new Date(Date.now() + nextAttemptMs).toISOString();
  const status = attemptCount >= MAX_ATTEMPTS ? 'failed' : 'pending';

  await query(
    `UPDATE tbpam_sync_queue
     SET attempt_count = $1,
         next_attempt_at = $2,
         last_error = $3,
         status = $4,
         updated_at = NOW()
     WHERE id = $5`,
    [attemptCount, nextAttemptAt, errorMessage, status, id],
    { isWrite: true }
  );
};

const executeTbpamSyncJob = async (job) => {
  const baseUrl = resolveTbpamServiceBaseUrl();
  const urlConfig = {
    timeout: 20000,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' }
  };
  if (baseUrl.startsWith('https://')) {
    urlConfig.httpsAgent = getHttpsAgent(baseUrl);
  }

  let response;
  const payload = job.payload || {};

  if (job.action === 'tbpam_create_user') {
    const url = `${baseUrl}/v1/tbpam/users`;
    response = await axios.post(url, payload, urlConfig);
  } else if (job.action === 'tbpam_update_user_password') {
    const url = `${baseUrl}/v1/tbpam/users/password`;
    response = await axios.post(url, payload, urlConfig);
  } else if (job.action === 'tbpam_delete_user') {
    const url = `${baseUrl}/v1/tbpam/users/by-username`;
    response = await axios.delete(url, { ...urlConfig, data: payload });
  } else {
    throw new Error(`Unsupported TBPAM sync action: ${job.action}`);
  }

  if (response.status < 200 || response.status >= 300) {
    throw new Error(`TBPAM sync failed with status ${response.status}: ${JSON.stringify(response.data)}`);
  }
};

const processPendingTbpamSyncJobs = async (limit = 50) => {
  const result = await query(
    `SELECT * FROM tbpam_sync_queue
     WHERE status = 'pending' AND next_attempt_at <= NOW()
     ORDER BY next_attempt_at ASC
     LIMIT $1`,
    [limit],
    { isWrite: true }
  );

  for (const job of result.rows) {
    try {
      await executeTbpamSyncJob(job);
      await markTbpamSyncJobSuccess(job.id);
      logger.info('TBPAM sync queued job completed', { id: job.id, action: job.action });
    } catch (error) {
      const nextAttemptCount = job.attempt_count + 1;
      const errorMessage = String(error.message || 'Unknown TBPAM sync error');
      await markTbpamSyncJobFailure(job.id, nextAttemptCount, errorMessage);
      logger.warn('TBPAM sync queued job failed', {
        id: job.id,
        action: job.action,
        attemptCount: nextAttemptCount,
        error: errorMessage
      });
    }
  }
};

const startTbpamSyncJob = () => {
  logger.info('Starting TBPAM sync queue processor', { cron: TBPAM_SYNC_CRON });
  cron.schedule(
    TBPAM_SYNC_CRON,
    async () => {
      try {
        await processPendingTbpamSyncJobs();
      } catch (error) {
        logger.error('TBPAM sync processor failed', { error: error.message });
      }
    },
    { scheduled: true }
  );
};

module.exports = {
  enqueueTbpamSyncJob,
  processPendingTbpamSyncJobs,
  startTbpamSyncJob
};
