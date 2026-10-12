import { buildPaginatedPayload } from './pagination.js';

export function sendSuccess(res, data = null, statusCode = 200) {
  return res.status(statusCode).json({ success: true, data });
}

export function sendPaginatedSuccess(res, { items, total, page, limit, searchQuery = '' }) {
  const payload = buildPaginatedPayload({ items, total, page, limit, searchQuery });
  return res.status(200).json(payload);
}

export function sendError(res, message, statusCode = 500, code = 'INTERNAL_ERROR') {
  return res.status(statusCode).json({ success: false, message, code });
}

export function parsePagination(query) {
  const limit = Math.min(Math.max(parseInt(query.limit ?? '15', 10) || 15, 1), 100);
  const page = Math.max(parseInt(query.page ?? '0', 10) || 0, 0);
  const offset = page * limit;
  const sortBy = typeof query.sortBy === 'string' ? query.sortBy : 'created_at';
  const sortOrder = query.sortOrder === 'asc' ? 'ASC' : 'DESC';
  return { limit, offset, page, sortBy, sortOrder };
}
