import { logger } from '../../../logger/logger.js';

/** Structured tbPAM logs — never pass password or tokens in meta. */
export function tbpamLog(level, message, meta = {}) {
  logger[level](`[TBPAM] ${message}`, meta);
}

export const tbpamInfo = (message, meta) => tbpamLog('info', message, meta);
export const tbpamWarn = (message, meta) => tbpamLog('warn', message, meta);
export const tbpamError = (message, meta) => tbpamLog('error', message, meta);
export const tbpamDebug = (message, meta) => tbpamLog('debug', message, meta);