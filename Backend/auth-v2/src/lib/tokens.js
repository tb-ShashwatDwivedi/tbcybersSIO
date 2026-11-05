import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function signAccessToken(payload) {
  const jti = crypto.randomUUID();
  return jwt.sign({ ...payload }, env.jwtAccessSecret, {
    expiresIn: env.jwtAccessTtlSeconds,
    jwtid: jti,
  });
}

export function signRefreshToken(payload) {
  return jwt.sign(payload, env.jwtRefreshSecret, {
    expiresIn: env.jwtRefreshTtlSeconds,
    jwtid: crypto.randomUUID(),
  });
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwtAccessSecret);
}

export function verifyRefreshToken(token) {
  return jwt.verify(token, env.jwtRefreshSecret);
}

export function generateOpaqueToken() {
  return crypto.randomBytes(48).toString('base64url');
}
