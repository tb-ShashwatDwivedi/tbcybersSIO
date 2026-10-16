import crypto from 'crypto';
import { env } from '../config/env.js';

const ALGO = 'aes-256-gcm';
const IV_LEN = 12;

function getKey() {
  const material = process.env.LDAP_SECRET_KEY || env.jwtAccessSecret;
  return crypto.createHash('sha256').update(String(material)).digest();
}

/**
 * Encrypt plaintext for DB storage. Output: base64(iv).base64(tag).base64(ciphertext)
 */
export function encryptSecret(plaintext) {
  if (plaintext == null || plaintext === '') {
    throw new Error('Cannot encrypt empty secret');
  }
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv(ALGO, getKey(), iv);
  const enc = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${enc.toString('base64')}`;
}

export function decryptSecret(payload) {
  if (!payload || typeof payload !== 'string') {
    throw new Error('Invalid encrypted secret');
  }
  const parts = payload.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted secret format');
  }
  const [ivB64, tagB64, dataB64] = parts;
  const decipher = crypto.createDecipheriv(ALGO, getKey(), Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const dec = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]);
  return dec.toString('utf8');
}
