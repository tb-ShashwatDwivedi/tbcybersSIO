const crypto = require('crypto');

const SECRET_FIELDS = ['username', 'email', 'password', 'newPassword', 'oldPassword'];

let keyPair;

function getKeyPair() {
  if (keyPair) return keyPair;
  const pem = process.env.CREDENTIAL_TRANSPORT_PRIVATE_KEY;
  if (pem && String(pem).includes('BEGIN')) {
    const privateKey = crypto.createPrivateKey(String(pem).replace(/\\n/g, '\n'));
    keyPair = { privateKey, publicKey: crypto.createPublicKey(privateKey) };
    return keyPair;
  }
  // shortcut: one key per process; set CREDENTIAL_TRANSPORT_PRIVATE_KEY when more than one gateway process serves login
  keyPair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  return keyPair;
}

function publicKeyResponse() {
  const spki = getKeyPair().publicKey.export({ type: 'spki', format: 'der' });
  return { spki: Buffer.from(spki).toString('base64') };
}

function openEnvelope(enc) {
  if (!enc || typeof enc !== 'object') {
    throw new Error('missing envelope');
  }
  const ek = Buffer.from(String(enc.ek || ''), 'base64');
  const iv = Buffer.from(String(enc.iv || ''), 'base64');
  const ct = Buffer.from(String(enc.ct || ''), 'base64');
  if (ek.length < 32 || iv.length !== 12 || ct.length < 17) {
    throw new Error('bad envelope');
  }
  const aesKey = crypto.privateDecrypt(
    {
      key: getKeyPair().privateKey,
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    ek
  );
  const tag = ct.subarray(ct.length - 16);
  const data = ct.subarray(0, ct.length - 16);
  const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, iv);
  decipher.setAuthTag(tag);
  const json = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  const fields = JSON.parse(json);
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
    throw new Error('bad envelope');
  }
  return fields;
}

function unwrapCredentialBody(req, res, next) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const hasPlainSecret = SECRET_FIELDS.some((key) => body[key] != null && String(body[key]) !== '');
  if (!body.enc) {
    if (hasPlainSecret) {
      return res.status(400).json({
        success: false,
        message: 'Encrypted credentials required',
        code: 'CREDENTIALS_NOT_ENCRYPTED',
      });
    }
    return next();
  }
  try {
    const fields = openEnvelope(body.enc);
    for (const key of SECRET_FIELDS) {
      if (fields[key] != null) body[key] = fields[key];
    }
    delete body.enc;
    req.body = body;
    return next();
  } catch (_) {
    return res.status(400).json({
      success: false,
      message: 'Could not read credentials',
      code: 'CREDENTIALS_DECRYPT_FAILED',
    });
  }
}

module.exports = {
  SECRET_FIELDS,
  publicKeyResponse,
  openEnvelope,
  unwrapCredentialBody,
  getKeyPair,
};
