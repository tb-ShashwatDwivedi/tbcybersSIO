const { query } = require('../database/db');
const passwordExpiration = require('./passwordExpiration.service');

const isUserSuperAdmin = (userId) => passwordExpiration.isUserSuperAdmin(userId);

const isUserAdministrator = async (userId) => {
  if (!userId) return false;
  const result = await query(
    `SELECT 1
     FROM user_roles ur
     INNER JOIN roles r ON ur.role_id = r.role_id
     WHERE ur.user_id = $1
       AND LOWER(r.role_name) IN ('admin', 'cyb.admin')
     LIMIT 1`,
    [userId]
  );
  return result.rowCount > 0;
};

module.exports = {
  isUserSuperAdmin,
  isUserAdministrator,
};
