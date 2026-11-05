const { query } = require('../database/query');
const Q = require('../queries/audit');

async function insert(entry) {
  const { rows } = await query(Q.INSERT, [
    entry.tenantId,
    entry.eventType,
    entry.actorUserId || null,
    entry.actorIp || null,
    entry.actorUserAgent || null,
    entry.targetUserId || null,
    entry.targetRoleId || null,
    entry.productCode || null,
    entry.resourceCode || null,
    entry.actionCode || null,
    entry.permissionKey || null,
    entry.decision || null,
    entry.reason || null,
    entry.contextSnapshot || null,
  ]);
  return rows[0];
}

module.exports = { insert };
