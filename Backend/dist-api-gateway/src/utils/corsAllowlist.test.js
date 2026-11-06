const http = require('http');
const express = require('express');
const cors = require('cors');
const { parseAllowedOrigins, createCorsOptions } = require('./corsAllowlist');

function request(server, headers) {
  const { port } = server.address();
  return new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: '127.0.0.1', port, path: '/ping', method: 'GET', headers },
      (res) => {
        res.resume();
        res.on('end', () => resolve(res.headers));
      }
    );
    req.on('error', reject);
    req.end();
  });
}

describe('corsAllowlist', () => {
  test('drops wildcard entries and keeps explicit origins', () => {
    expect(parseAllowedOrigins(' https://ui.example ,*,https://api.example ')).toEqual([
      'https://ui.example',
      'https://api.example',
    ]);
  });

  test('allows a listed origin with credentials and blocks the rest', async () => {
    const app = express();
    app.use(cors(createCorsOptions(['https://ui.example'])));
    app.get('/ping', (_req, res) => res.json({ ok: true }));
    const server = await new Promise((resolve) => {
      const listening = app.listen(0, () => resolve(listening));
    });
    try {
      const allowed = await request(server, { Origin: 'https://ui.example' });
      expect(allowed['access-control-allow-origin']).toBe('https://ui.example');
      expect(allowed['access-control-allow-credentials']).toBe('true');

      const blocked = await request(server, { Origin: 'https://evil.example' });
      expect(blocked['access-control-allow-origin']).toBeUndefined();

      const noOrigin = await request(server, {});
      expect(noOrigin['access-control-allow-origin']).toBeUndefined();
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
