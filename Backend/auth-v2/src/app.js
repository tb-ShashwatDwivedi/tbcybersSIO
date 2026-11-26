import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { requestId } from './middleware/request-id.js';
import { attachClientIp } from './middleware/client-ip.js';
import { errorHandler } from './middleware/error-handler.js';
import routes from './routes/index.js';
import { setupSwagger } from './swagger.js';
import { parseCorsOrigins } from './lib/cors-origins.js';

export function createApp() {
  const app = express();

  // Express req.ip follows X-Forwarded-For when behind dist-api-gateway (TRUST_PROXY hop count, default 1).
  app.set('trust proxy', env.trustProxy);

  app.disable('x-powered-by');
  app.use(
    helmet({
      xXssProtection: false,
      // ponytail: HTTP-only dev/LAN — default helmet CSP upgrades http→https and breaks Swagger UI
      contentSecurityPolicy: env.nodeEnv === 'production',
      strictTransportSecurity: env.nodeEnv === 'production',
    })
  );

  const corsOrigins = parseCorsOrigins(env.corsOrigin);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '5mb' }));
  app.use(requestId);
  app.use(attachClientIp);

  setupSwagger(app);

  app.use('/v2/api/', routes);

  app.use(errorHandler);

  return app;
}
