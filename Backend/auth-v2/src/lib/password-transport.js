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

export function decryptTransportFields(fields) {
  return (req, _res, next) => {
    const body = req.body;
    if (body && typeof body === 'object') {
      for (const field of fields) {
        if (body[field] == null || body[field] === '') continue;
        try {
          body[field] = decryptTransportField(body[field]);
        } catch {
          // shortcut: plaintext still accepted until every client sends ciphertext
        }
      }
    }
    next();
  };
}
