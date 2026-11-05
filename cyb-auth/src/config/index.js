const path = require('path');
require('dotenv').config({ path: path.resolve(process.cwd(), '.env') });

const nodeEnv = process.env.NODE_ENV || 'development';

const config = {
  nodeEnv,
  isProduction: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port: Number(process.env.PORT) || 8090,
  db: {
    host: process.env.AUTH_PG_HOST || 'localhost',
    port: Number(process.env.AUTH_PG_PORT) || 5432,
    user: process.env.AUTH_PG_USER || 'postgres',
    password: process.env.AUTH_PG_PASSWORD || '',
    database: process.env.AUTH_PG_DATABASE || 'tbcybersio',
  },
  jwt: {
    secret: process.env.JWT_SECRET,
    accessTtl: process.env.JWT_EXPIRES_IN || '15m',
    refreshTtl: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },
  rateLimit: {
    windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 900_000,
    max: Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
  },
};

module.exports = config;
