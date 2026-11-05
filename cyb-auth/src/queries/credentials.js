module.exports = {
  CREATE: `
    INSERT INTO user_credentials (user_id, password_hash)
    VALUES ($1, $2)
    RETURNING *
  `,
  UPDATE_FAILED_ATTEMPTS: `
    UPDATE user_credentials
    SET failed_login_attempts = $2,
        locked_until = $3,
        updated_at = now()
    WHERE user_id = $1
    RETURNING *
  `,
  RESET_FAILED_ATTEMPTS: `
    UPDATE user_credentials
    SET failed_login_attempts = 0,
        locked_until = NULL,
        updated_at = now()
    WHERE user_id = $1
  `,
};
