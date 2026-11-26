import { query } from '../database/pool.js';
import { env } from '../config/env.js';

const SCHEMA = env.pgSchema;

const VALID_ACTIONS = new Set([
  'tbpam_create_user',
  'tbpam_update_user_password',
  'tbpam_delete_user',
]);

export async function enqueueJob(action, payload) {
  if (!VALID_ACTIONS.has(action)) {
    throw new Error(`Invalid TBPAM sync action: ${action}`);
  }
  await query(
    `INSERT INTO ${SCHEMA}.tbpam_sync_queue (action, payload, attempt_count, next_attempt_at, status, created_at, updated_at)
     VALUES ($1, $2, 0, now(), 'pending', now(), now())`,
    [action, payload],
    { isWrite: true }
  );
}

export async function countQueueByStatus() {
  const res = await query(
    `SELECT status, count(*)::int AS n
     FROM ${SCHEMA}.tbpam_sync_queue
     GROUP BY status
     ORDER BY status`
  );
  return res.rows;
}

export async function fetchPendingJobs(limit = 50) {
  const res = await query(
    `SELECT * FROM ${SCHEMA}.tbpam_sync_queue
     WHERE status = 'pending' AND next_attempt_at <= now()
     ORDER BY next_attempt_at ASC
     LIMIT $1`,
    [limit]
  );
  return res.rows;
}

export async function markJobCompleted(id) {
  await query(
    `UPDATE ${SCHEMA}.tbpam_sync_queue
     SET status = 'completed', updated_at = now()
     WHERE id = $1`,
    [id],
    { isWrite: true }
  );
}

export async function markJobFailed(id, attemptCount, errorMessage, maxAttempts) {
  const delayMs = Math.min(24 * 60 * 60 * 1000, 2 ** attemptCount * 60 * 1000);
  const nextAt = new Date(Date.now() + delayMs).toISOString();
  const status = attemptCount >= maxAttempts ? 'failed' : 'pending';
  await query(
    `UPDATE ${SCHEMA}.tbpam_sync_queue
     SET attempt_count = $1,
         next_attempt_at = $2,
         last_error = $3,
         status = $4,
         updated_at = now()
     WHERE id = $5`,
    [attemptCount, nextAt, errorMessage, status, id],
    { isWrite: true }
  );
}
