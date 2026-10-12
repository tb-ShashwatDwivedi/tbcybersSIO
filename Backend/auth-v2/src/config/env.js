import dotenv from 'dotenv';

dotenv.config();

const required = ['PGHOST', 'PGUSER', 'PGPASSWORD', 'PGDATABASE', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'];

for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  pgHost: process.env.PGHOST,
  pgPort: parseInt(process.env.PGPORT || '5432', 10),
  pgUser: process.env.PGUSER,
  pgPassword: process.env.PGPASSWORD,
  pgDatabase: process.env.PGDATABASE,
  pgSchema: process.env.PGSCHEMA || 'cybersio',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET,
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET,
  jwtAccessTtlSeconds: parseInt(process.env.JWT_ACCESS_TTL_SECONDS || '900', 10),
  jwtRefreshTtlSeconds: parseInt(process.env.JWT_REFRESH_TTL_SECONDS || '604800', 10),
  logLevel: process.env.LOG_LEVEL || 'info',
  logDir: process.env.LOG_DIR || 'logs',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  serverType: (process.env.SERVER_TYPE || 'http').toLowerCase(),
  keyPath: process.env.KEY_PATH,
  certPath: process.env.CERT_PATH,
};

if (env.serverType === 'https' && (!env.keyPath || !env.certPath)) {
  throw new Error('SERVER_TYPE=https requires KEY_PATH and CERT_PATH');
}
