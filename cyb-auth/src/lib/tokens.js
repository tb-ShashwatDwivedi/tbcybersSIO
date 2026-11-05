const jwt = require('jsonwebtoken');
const { randomUUID } = require('crypto');
const config = require('../config');
const AppError = require('./app-error');

function assertJwtConfigured() {
  if (!config.jwt.secret) {
    throw AppError.serviceUnavailable('JWT is not configured');
  }
}

function buildAccessPayload({ user, session }) {
  return {
    sub: user.id,
    tenant_id: user.tenant_id,
    session_id: session.id,
    jti: session.jwt_id,
    username: user.username,
    email: user.email,
  };
}

function signAccessToken(payload) {
  assertJwtConfigured();
  return jwt.sign(payload, config.jwt.secret, {
    expiresIn: config.jwt.accessTtl,
  });
}

function signRefreshToken(payload) {
  assertJwtConfigured();
  return jwt.sign(payload, config.jwt.secret, {
    expiresIn: config.jwt.refreshTtl,
  });
}

function verifyAccessToken(token) {
  assertJwtConfigured();
  try {
    return jwt.verify(token, config.jwt.secret);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw AppError.unauthorized('Access token expired');
    }
    throw AppError.unauthorized('Invalid access token');
  }
}

function newSessionId() {
  return randomUUID();
}

module.exports = {
  buildAccessPayload,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  newSessionId,
};
