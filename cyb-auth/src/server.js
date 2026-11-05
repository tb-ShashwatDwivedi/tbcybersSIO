const createApp = require('./app');
const config = require('./config');
const logger = require('./lib/logger');
const { getPool, closePool } = require('./database/pool');

async function start() {
  await getPool().query('SELECT 1');

  const app = createApp();
  const server = app.listen(config.port, () => {
    logger.info(`cyb-auth listening on port ${config.port}`);
  });

  const shutdown = async (signal) => {
    logger.info(`${signal} received — shutting down`);
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

if (require.main === module) {
  start().catch((err) => {
    logger.error(`Failed to start: ${err.message}`);
    process.exit(1);
  });
}

module.exports = { start };
