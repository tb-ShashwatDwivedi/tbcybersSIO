const fs = require('fs');
const https = require('https');
const os = require('os');
const path = require('path');
const tls = require('tls');
const { execFileSync, spawn } = require('child_process');
const { buildHttpsOptions } = require('./tlsOptions');

function makeCertDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gw-tls-'));
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048',
    '-keyout', path.join(dir, 'key.pem'),
    '-out', path.join(dir, 'cert.pem'),
    '-days', '1', '-nodes', '-subj', '/CN=localhost',
  ], { stdio: 'ignore' });
  return dir;
}

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

function nodeHandshake(port, extra) {
  return new Promise((resolve) => {
    let socket;
    try {
      socket = tls.connect({
        host: '127.0.0.1',
        port,
        servername: 'localhost',
        rejectUnauthorized: false,
        ...extra,
      }, () => {
        const cipher = socket.getCipher();
        socket.end();
        resolve({
          ok: true,
          protocol: socket.getProtocol(),
          cipher: cipher && cipher.standardName,
        });
      });
    } catch (err) {
      resolve({ ok: false, error: err.code || err.message });
      return;
    }
    socket.on('error', (err) => resolve({ ok: false, error: err.code || err.message }));
  });
}

function opensslHandshake(port, args) {
  return new Promise((resolve) => {
    const child = spawn('openssl', [
      's_client', '-connect', `127.0.0.1:${port}`, '-servername', 'localhost', ...args,
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (chunk) => { out += chunk; });
    child.stderr.on('data', (chunk) => { out += chunk; });
    const timer = setTimeout(() => child.kill('SIGKILL'), 2000);
    child.on('close', () => {
      clearTimeout(timer);
      const protocol = (out.match(/Protocol\s*:\s*(\S+)/) || out.match(/New,\s*(TLSv\d(?:\.\d)?)/) || [])[1] || null;
      const cipher = (out.match(/Cipher\s*(?:is|:)\s*(\S+)/) || [])[1] || null;
      const negotiated = Boolean(cipher && cipher !== '0000' && protocol);
      resolve({ ok: negotiated, protocol, cipher });
    });
  });
}

describe('TLS handshake policy', () => {
  let server;
  let port;
  let certDir;

  beforeAll(async () => {
    certDir = makeCertDir();
    const options = buildHttpsOptions(
      path.join(certDir, 'key.pem'),
      path.join(certDir, 'cert.pem'),
    );
    server = https.createServer(options, (_req, res) => {
      res.writeHead(200);
      res.end('ok');
    });
    port = await listen(server);
  });

  afterAll((done) => {
    fs.rmSync(certDir, { recursive: true, force: true });
    server.close(done);
  });

  it('rejects TLS 1.0 and TLS 1.1', async () => {
    const tls10 = await opensslHandshake(port, ['-tls1']);
    const tls11 = await opensslHandshake(port, ['-tls1_1']);
    expect(tls10.ok).toBe(false);
    expect(tls11.ok).toBe(false);
  });

  it('rejects weak TLS 1.2 cipher suites', async () => {
    const cases = [
      'ECDHE-RSA-AES128-SHA:AES128-SHA',
      'AES128-GCM-SHA256:AES256-GCM-SHA384',
      'DHE-RSA-AES128-GCM-SHA256',
    ];
    for (const ciphers of cases) {
      const result = await nodeHandshake(port, {
        minVersion: 'TLSv1.2',
        maxVersion: 'TLSv1.2',
        ciphers,
      });
      expect(result.ok).toBe(false);
    }
  });

  it('accepts TLS 1.2 ECDHE-GCM and ChaCha20 and TLS 1.3 AEAD suites', async () => {
    const approved12 = [
      'ECDHE-RSA-AES128-GCM-SHA256',
      'ECDHE-RSA-AES256-GCM-SHA384',
      'ECDHE-RSA-CHACHA20-POLY1305',
    ];
    for (const ciphers of approved12) {
      const result = await nodeHandshake(port, {
        minVersion: 'TLSv1.2',
        maxVersion: 'TLSv1.2',
        ciphers,
      });
      expect(result).toEqual(expect.objectContaining({ ok: true, protocol: 'TLSv1.2' }));
    }

    const tls13 = await nodeHandshake(port, { minVersion: 'TLSv1.3', maxVersion: 'TLSv1.3' });
    expect(tls13.ok).toBe(true);
    expect(tls13.protocol).toBe('TLSv1.3');
    expect(tls13.cipher).toMatch(/GCM|CHACHA20/);

    const openssl13 = await opensslHandshake(port, ['-tls1_3']);
    expect(openssl13.ok).toBe(true);
    expect(openssl13.protocol).toBe('TLSv1.3');
    expect(openssl13.cipher).toMatch(/GCM|CHACHA20/);
  });

  it('rejects TLS 1.3 CCM and CCM_8', async () => {
    const ccm = await nodeHandshake(port, {
      minVersion: 'TLSv1.3',
      maxVersion: 'TLSv1.3',
      ciphers: 'TLS_AES_128_CCM_SHA256',
    });
    expect(ccm.ok).toBe(false);

    const ccm8 = await opensslHandshake(port, ['-tls1_3', '-ciphersuites', 'TLS_AES_128_CCM_8_SHA256']);
    const ccmFull = await opensslHandshake(port, ['-tls1_3', '-ciphersuites', 'TLS_AES_128_CCM_SHA256']);
    expect(ccm8.ok).toBe(false);
    expect(ccmFull.ok).toBe(false);
  });
});
