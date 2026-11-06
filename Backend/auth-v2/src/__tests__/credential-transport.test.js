import crypto from 'crypto';
import { publicKeyPayload, openEnvelope } from '../lib/credential-transport.js';

function sealLikeBrowser(spkiB64, fields) {
  const publicKey = crypto.createPublicKey({
    key: Buffer.from(spkiB64, 'base64'),
    format: 'der',
    type: 'spki',
  });
  const aesKey = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv);
  const body = Buffer.concat([
    cipher.update(JSON.stringify(fields), 'utf8'),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  const ek = crypto.publicEncrypt(
    {
      key: publicKey,
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    aesKey
  );
  return {
    ek: ek.toString('base64'),
    iv: iv.toString('base64'),
    ct: body.toString('base64'),
  };
}

test('auth-v2 opens the same envelope the browser sends', () => {
  const { spki } = publicKeyPayload();
  const enc = sealLikeBrowser(spki, { email: 'ada@example.com', password: 's3cret!' });
  expect(openEnvelope(enc)).toEqual({ email: 'ada@example.com', password: 's3cret!' });
  expect(JSON.stringify(enc)).not.toContain('s3cret');
});
