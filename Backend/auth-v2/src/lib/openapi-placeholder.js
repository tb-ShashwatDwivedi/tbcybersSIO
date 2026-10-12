import { ValidationError } from './app-error.js';

/** OpenAPI / Swagger UI default values when a schema has `type` but no `example`. */
const OPENAPI_TYPE_PLACEHOLDERS = new Set(['string', 'number', 'integer', 'boolean']);

export function assertNotOpenApiPlaceholder(field, value) {
  if (value == null || typeof value !== 'string') return;
  const trimmed = value.trim();
  if (!trimmed) return;
  if (OPENAPI_TYPE_PLACEHOLDERS.has(trimmed.toLowerCase())) {
    throw new ValidationError(
      `${field} must be a real value, not the OpenAPI placeholder "${trimmed}"`
    );
  }
}
