import request from 'supertest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';

describe('swagger', () => {
  const app = createApp();
  const isProduction = env.nodeEnv === 'production';

  test('serves OpenAPI JSON export when not in production', async () => {
    const res = await request(app).get('/api-docs.json');

    if (isProduction) {
      expect(res.status).toBe(404);
      return;
    }

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.paths['/v2/api/health']).toBeDefined();
    expect(res.body.paths['/v2/api/auth/login'].post.requestBody).toBeDefined();
    expect(res.body.paths['/v2/api/tenants'].post.requestBody).toBeDefined();
    expect(res.body.paths['/v2/api/tenants'].get.security).toBeDefined();
    expect(res.body.paths['/v2/api/licenses'].get.tags).toContain('License');
  });

  test('serves Swagger UI when not in production', async () => {
    const res = await request(app).get('/api-docs/');

    if (isProduction) {
      expect(res.status).toBe(404);
      return;
    }

    expect(res.status).toBe(200);
    expect(res.text).toContain('swagger-ui');
  });
});
