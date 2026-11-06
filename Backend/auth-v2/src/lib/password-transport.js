import crypto from 'crypto';

const PASSWORD_TRANSPORT_KEY = '1234567890123456';
const PASSWORD_TRANSPORT_IV = '1234567890123456';

/** Same AES-128-CBC body cipher as the gateway and shared-lib encrypt_Password. */
export function decryptTransportField(encrypted) {
  if (encrypted == null || encrypted === '') return encrypted;
  const decipher = crypto.createDecipheriv(
    'aes-128-cbc',
    Buffer.from(PASSWORD_TRANSPORT_KEY, 'utf8'),
    Buffer.from(PASSWORD_TRANSPORT_IV, 'utf8')
  );
  let decrypted = decipher.update(String(encrypted), 'base64', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

export function openTransportBody(body, fields) {
  if (!body || typeof body !== 'object') return body;
  for (const field of fields) {
    if (body[field] == null || body[field] === '') continue;
    try {
      body[field] = decryptTransportField(body[field]);
    } catch {
      // plaintext still accepted; a second decrypt of an already-open value throws
    }
  }
  return body;
}

export function decryptTransportFields(fields) {
  return (req, _res, next) => {
    openTransportBody(req.body, fields);
    next();
  };
}
