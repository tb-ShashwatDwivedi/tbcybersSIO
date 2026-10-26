const crypto = require('crypto');

const PASSWORD_TRANSPORT_KEY = '1234567890123456';
const PASSWORD_TRANSPORT_IV = '1234567890123456';

/**
 * Decrypt AES-128-CBC payload from frontend (CryptoJS-compatible base64 ciphertext).
 */
const decryptTransportPassword = (encrypted) => {
  if (encrypted == null || encrypted === '') {
    return encrypted;
  }
  const text = String(encrypted);
  const key = Buffer.from(PASSWORD_TRANSPORT_KEY, 'utf8');
  const iv = Buffer.from(PASSWORD_TRANSPORT_IV, 'utf8');
  const decipher = crypto.createDecipheriv('aes-128-cbc', key, iv);
  let decrypted = decipher.update(text, 'base64', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
};

/**
 * Decrypt listed req.body fields in place. On failure, leaves value unchanged (plain password fallback).
 */
const applyTransportPasswordDecrypt = (body, fields) => {
  if (!body || typeof body !== 'object') {
    return;
  }
  for (const field of fields) {
    if (body[field] == null || body[field] === '') {
      continue;
    }
    try {
      body[field] = decryptTransportPassword(body[field]);
    } catch {
      // shortcut: allow legacy plain passwords until all clients encrypt
    }
  }
};

module.exports = {
  decryptTransportPassword,
  applyTransportPasswordDecrypt,
};
