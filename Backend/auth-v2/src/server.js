import fs from 'fs';
import https from 'https';
import os from 'os';
import 'dotenv/config';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { initReady } from './database/pool.js';
import { logger, registerProcessHandlers } from './logger/logger.js';
import { startLdapSyncScheduler } from './services/ldap-sync.service.js';
import * as tbpamFacade from './services/integrations/tbpam/tbpam.facade.js';

registerProcessHandlers();

function getProtocol() {
  return env.serverType === 'https' ? 'https' : 'http';
}

function getLanUrls(port) {
  const protocol = getProtocol();
  const urls = [];
  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.internal || (address.family !== 'IPv4' && address.family !== 4)) continue;
      urls.push(`${protocol}://${address.address}:${port}`);
    }
  }
  return urls;
}

function listen(app, host, port, onListening) {
  if (env.serverType === 'https') {
    https
      .createServer(
        {
          key: fs.readFileSync(env.keyPath),
          cert: fs.readFileSync(env.certPath),
        },
        app
      )
      .listen(port, host, onListening);
    return;
  }
  app.listen(port, host, onListening);
}

async function start() {
  await initReady;
  startLdapSyncScheduler();
  tbpamFacade.startWorker();

  const app = createApp();
  const host = process.env.HOST || '0.0.0.0';
  const protocol = getProtocol();

  listen(app, host, env.port, () => {
    const localUrl = `${protocol}://127.0.0.1:${env.port}`;
    const lanUrls = getLanUrls(env.port);

    logger.info('CyberSIO Auth API started', {
      host,
      port: env.port,
      serverType: env.serverType,
      env: env.nodeEnv,
      health: `${localUrl}/v2/api/health`,
      ...(env.nodeEnv !== 'production' && {
        swaggerUi: `${localUrl}/api-docs/`,
        swaggerJson: `${localUrl}/api-docs.json`,
        swaggerUiLan: lanUrls.map((url) => `${url}/api-docs/`),
      }),
    });
  });
}

start().catch((err) => {
  logger.error('Failed to start server', { error: err.message });
  process.exit(1);
});
