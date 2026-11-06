const crypto = require('crypto');
const http = require('http');
const express = require('express');
const {
  publicKeyResponse,
  openEnvelope,
  unwrapCredentialBody,
} = require('./credentialTransport');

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

describe('credentialTransport', () => {
  test('round-trips username and password and rejects plaintext', (done) => {
    const { spki } = publicKeyResponse();
    const enc = sealLikeBrowser(spki, { username: 'ada', password: 's3cret!' });
    expect(openEnvelope(enc)).toEqual({ username: 'ada', password: 's3cret!' });
    expect(JSON.stringify(enc)).not.toContain('s3cret');
    expect(JSON.stringify(enc)).not.toContain('ada');

    const app = express();
    app.use(express.json());
    app.post('/login', unwrapCredentialBody, (req, res) => {
      res.json({ username: req.body.username, password: req.body.password });
    });
    const server = app.listen(0, () => {
      const { port } = server.address();
      const payload = JSON.stringify({ enc, captcha: 'ab' });
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path: '/login',
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(payload),
          },
        },
        (res) => {
          let raw = '';
          res.on('data', (chunk) => {
            raw += chunk;
          });
          res.on('end', () => {
            server.close();
            expect(res.statusCode).toBe(200);
            expect(JSON.parse(raw)).toEqual({ username: 'ada', password: 's3cret!' });
            done();
          });
        }
      );
      req.write(payload);
      req.end();
    });
  });

  test('plaintext password is rejected', (done) => {
    const app = express();
    app.use(express.json());
    app.post('/login', unwrapCredentialBody, (_req, res) => res.json({ ok: true }));
    const server = app.listen(0, () => {
      const { port } = server.address();
      const payload = JSON.stringify({ username: 'ada', password: 'plain' });
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path: '/login',
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(payload),
          },
        },
        (res) => {
          res.resume();
          res.on('end', () => {
            server.close();
            expect(res.statusCode).toBe(400);
            done();
          });
        }
      );
      req.write(payload);
      req.end();
    });
  });
});
