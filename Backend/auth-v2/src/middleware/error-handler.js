import { AppError } from '../lib/app-error.js';
import { sendError } from '../lib/http-response.js';
import { logger, logError } from '../logger/logger.js';

export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    logger.warn('Operational error', { code: err.code, message: err.message, path: req.path });
    return sendError(res, err.message, err.statusCode, err.code);
  }

  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    logger.warn(err.message || 'Invalid or expired token', {
      name: err.name,
      path: req.path,
      method: req.method,
    });
    return sendError(res, 'Invalid or expired token', 401, 'UNAUTHORIZED');
  }

  if (err.code === '23503') {
    return sendError(res, 'Referenced resource does not exist', 400, 'VALIDATION_ERROR');
  }

  if (err.code === '23505') {
    return sendError(res, 'Resource already exists', 409, 'CONFLICT');
  }

  if (typeof err.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600) {
    logger.warn('Operational error (legacy)', { message: err.message, path: req.path });
    return sendError(res, err.message || 'Request failed', err.statusCode, err.code || 'VALIDATION_ERROR');
  }

  logError(err, { path: req.path, method: req.method });

  return sendError(res, 'Internal server error', 500, 'INTERNAL_ERROR');
}
