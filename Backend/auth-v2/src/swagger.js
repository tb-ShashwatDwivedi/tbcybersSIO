import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { openApiSpec } from './docs/openapi.js';

export function setupSwagger(app) {
  if (env.nodeEnv === 'production') {
    return;
  }

  app.get('/api-docs.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.json(openApiSpec);
  });

  app.use(
    '/api-docs',
    swaggerUi.serve,
    swaggerUi.setup(openApiSpec, {
      customSiteTitle: 'CyberSIO Auth/RBAC Service',
      swaggerOptions: {
        persistAuthorization: true,
        url: '/api-docs.json',
      },
    })
  );
}
