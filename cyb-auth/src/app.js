const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const config = require('./config');
const logger = require('./lib/logger');
const requestId = require('./middleware/request-id');
const routes = require('./routes/index.route');
const { notFound, errorHandler } = require('./middleware/error-handler');

function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(requestId);
  app.use(helmet());
  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use(
    rateLimit({
      windowMs: config.rateLimit.windowMs,
      max: config.rateLimit.max,
      standardHeaders: true,
      legacyHeaders: false,
      handler: (req, res) => {
        res.status(429).json({
          success: false,
          error: {
            code: 'RATE_LIMIT_EXCEEDED',
            message: 'Too many requests',
            requestId: req.id,
          },
        });
      },
    })
  );

  if (!config.isTest) {
    app.use((req, res, next) => {
      const started = Date.now();
      res.on('finish', () => {
        logger.info('request', {
          requestId: req.id,
          method: req.method,
          path: req.originalUrl,
          status: res.statusCode,
          durationMs: Date.now() - started,
        });
      });
      next();
    });
  }

  app.get('/health', (req, res) => {
    res.status(200).json({
      success: true,
      data: {
        service: 'cyb-auth',
        status: 'ok',
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.use('/api/v1', routes);
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
