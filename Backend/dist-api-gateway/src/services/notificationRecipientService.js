const { query } = require('../database/db');

const SELECT_COLUMNS = `
  id,
  user_id,
  user_name,
  channel,
  address,
  display_name,
  is_active,
  sort_order,
  metadata,
  created_at,
  updated_at,
  deleted_at,
  created_by,
  updated_by
`;

const notFoundError = () => {
  const err = new Error('Notification recipient not found');
  err.status = 404;
  return err;
};

async function listRecipients({ userId, channel, isActive, includeDeleted = false }) {
  const conditions = [];
  const params = [];

  if (!includeDeleted) {
    conditions.push('deleted_at IS NULL');
  }
  if (userId) {
    params.push(userId);
    conditions.push(`user_id = $${params.length}`);
  }
  if (channel) {
    params.push(channel);
    conditions.push(`channel = $${params.length}`);
  }
  if (typeof isActive === 'boolean') {
    params.push(isActive);
    conditions.push(`is_active = $${params.length}`);
  }

  let sql = `SELECT ${SELECT_COLUMNS} FROM notification_recipients`;
  if (conditions.length) {
    sql += ` WHERE ${conditions.join(' AND ')}`;
  }
  sql += ' ORDER BY sort_order ASC, created_at ASC';

  const result = await query(sql, params);
  return result.rows;
}

async function getRecipientById(id, { includeDeleted = false } = {}) {
  const params = [id];
  let sql = `SELECT ${SELECT_COLUMNS} FROM notification_recipients WHERE id = $1`;
  if (!includeDeleted) {
    sql += ' AND deleted_at IS NULL';
  }
  const result = await query(sql, params);
  return result.rows[0] || null;
}

async function createRecipient(payload, actorUserId) {
  const {
    user_id: userId = null,
    user_name: userName = null,
    channel,
    address,
    display_name: displayName = null,
    is_active: isActive = true,
    sort_order: sortOrder = 0,
    metadata = {},
  } = payload;

  const sql = `
    INSERT INTO notification_recipients (
      user_id,
      user_name,
      channel,
      address,
      display_name,
      is_active,
      sort_order,
      metadata,
      created_by,
      updated_by
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $9)
    RETURNING ${SELECT_COLUMNS}
  `;

  const result = await query(
    sql,
    [
      userId,
      userName,
      channel,
      address,
      displayName,
      isActive,
      sortOrder,
      JSON.stringify(metadata),
      actorUserId,
    ],
    { isWrite: true }
  );
  return result.rows[0];
}

async function updateRecipient(id, payload, actorUserId) {
  const existing = await getRecipientById(id);
  if (!existing) {
    throw notFoundError();
  }

  const allowed = {
    user_id: payload.user_id,
    user_name: payload.user_name,
    channel: payload.channel,
    address: payload.address,
    display_name: payload.display_name,
    is_active: payload.is_active,
    sort_order: payload.sort_order,
  };

  const fields = [];
  const params = [id];

  for (const [column, value] of Object.entries(allowed)) {
    if (value !== undefined) {
      params.push(value);
      fields.push(`${column} = $${params.length}`);
    }
  }

  if (payload.metadata !== undefined) {
    params.push(JSON.stringify(payload.metadata));
    fields.push(`metadata = $${params.length}::jsonb`);
  }

  if (!fields.length) {
    return existing;
  }

  params.push(actorUserId);
  fields.push(`updated_by = $${params.length}`);
  fields.push('updated_at = NOW()');

  const sql = `
    UPDATE notification_recipients
    SET ${fields.join(', ')}
    WHERE id = $1 AND deleted_at IS NULL
    RETURNING ${SELECT_COLUMNS}
  `;

  const result = await query(sql, params, { isWrite: true });
  if (!result.rows[0]) {
    throw notFoundError();
  }
  return result.rows[0];
}

async function deleteRecipient(id, actorUserId) {
  const sql = `
    UPDATE notification_recipients
    SET deleted_at = NOW(),
        updated_at = NOW(),
        updated_by = $2,
        is_active = FALSE
    WHERE id = $1 AND deleted_at IS NULL
    RETURNING ${SELECT_COLUMNS}
  `;
  const result = await query(sql, [id, actorUserId], { isWrite: true });
  if (!result.rows[0]) {
    throw notFoundError();
  }
  return result.rows[0];
}

module.exports = {
  listRecipients,
  getRecipientById,
  createRecipient,
  updateRecipient,
  deleteRecipient,
};
