const crypto = require('crypto');

/** Same key/IV as Frontend/shared-lib `config.js` (CryptoJS AES-128-CBC). */
const CLIENT_CONFIG_ENCRYPTION_KEY = '1234567890123456';
const CLIENT_CONFIG_ENCRYPTION_IV = '1234567890123456';

const keyBuffer = Buffer.from(CLIENT_CONFIG_ENCRYPTION_KEY, 'utf8');
const ivBuffer = Buffer.from(CLIENT_CONFIG_ENCRYPTION_IV, 'utf8');

const encryptClientConfigValue = (plaintext) => {
  if (plaintext == null) {
    return '';
  }
  const cipher = crypto.createCipheriv('aes-128-cbc', keyBuffer, ivBuffer);
  let encrypted = cipher.update(String(plaintext), 'utf8', 'base64');
  encrypted += cipher.final('base64');
  return encrypted;
};

const CLIENT_CONFIG_PLAIN_KEYS = new Set([
  'AISOC_NGSIEM_Refresh_Time',
  'idleTimeout',
  'PROBE_TIMEOUT_MS',
  'BACKEND_CACHE_TTL_MS',
  'MFE_CACHE_PREFIX',
  'PATCH_API_TIMEOUT',
]);

const encryptClientConfigObject = (payload) => {
  const out = {};
  for (const [field, value] of Object.entries(payload)) {
    if (CLIENT_CONFIG_PLAIN_KEYS.has(field)) {
      out[field] = value;
      continue;
    }
    if (value == null) {
      out[field] = '';
      continue;
    }
    const serialized =
      typeof value === 'object' ? JSON.stringify(value) : String(value);
    out[field] = encryptClientConfigValue(serialized);
  }
  return out;
};

module.exports = {
  CLIENT_CONFIG_ENCRYPTION_KEY,
  CLIENT_CONFIG_ENCRYPTION_IV,
  encryptClientConfigValue,
  encryptClientConfigObject,
};