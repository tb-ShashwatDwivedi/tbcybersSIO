import fs from 'fs';
import path from 'path';
import { env } from '../config/env.js';

const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };
const currentLevel = LEVELS[env.logLevel] ?? LEVELS.info;

function istTimestamp() {
  return new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).replace(',', '') + ' IST';
}

function ensureLogDir() {
  if (!fs.existsSync(env.logDir)) {
    fs.mkdirSync(env.logDir, { recursive: true });
  }
}

function writeLine(level, message, meta = {}) {
  if (LEVELS[level] > currentLevel) return;

  const metaParts = Object.entries(meta)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`)
    .join(' ');

  const line = `${istTimestamp()} [${level.toUpperCase()}] ${message}${metaParts ? ' ' + metaParts : ''}\n`;

  ensureLogDir();
  const file = level === 'error' ? 'error.log' : 'app.log';
  fs.appendFileSync(path.join(env.logDir, file), line);

  if (env.nodeEnv !== 'production') {
    process.stdout.write(line);
  }
}

export const logger = {
  info: (message, meta) => writeLine('info', message, meta),
  warn: (message, meta) => writeLine('warn', message, meta),
  error: (message, meta) => writeLine('error', message, meta),
  debug: (message, meta) => writeLine('debug', message, meta),
};

export function registerProcessHandlers() {
  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception', { error: err.message });
    process.exit(1);
  });

  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled rejection', { error: String(reason) });
  });
}
