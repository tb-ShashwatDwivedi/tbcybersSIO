const { verifyToken } = require('./verifyTokenMiddleware');

/**
 * Same as gateway verifyToken (JWT + single active server session).
 * Used by licensing and other routes that previously used authMiddleware.
 */
const authMiddleware = verifyToken;

module.exports = { authMiddleware };
