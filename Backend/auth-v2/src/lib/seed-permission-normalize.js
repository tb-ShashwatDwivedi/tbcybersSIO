import { ValidationError } from './app-error.js';
import { parsePermissionKey } from './permission-key.js';

function slugifyResource(value) {
  const slug = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!slug || slug.length > 100) {
    throw new ValidationError('resource must be 1–100 characters (letters, numbers, underscore)');
  }
  return slug;
}

function normalizeActionCode(value) {
  const code = String(value || '').trim().toLowerCase();
  if (!code || !/^[a-z][a-z0-9_]{0,99}$/.test(code)) {
    throw new ValidationError('action must be a valid action code');
  }
  return code;
}

function tryParseCatalogKey(value) {
  try {
    return parsePermissionKey(value).permissionKey;
  } catch {
    return null;
  }
}

// Intent: tbSOAR permissions.json uses snake_case batch rows; description holds canonical permission_key.
export function normalizeSeedPermissionItem(item) {
  if (typeof item === 'string') {
    const permissionKey = tryParseCatalogKey(item);
    if (!permissionKey) {
      throw new ValidationError('Invalid permission key string');
    }
    return { permissionKey, description: permissionKey };
  }
  if (!item || typeof item !== 'object') {
    throw new ValidationError('Invalid permission entry in permissions array');
  }

  const resourceName = item.resourceName ?? item.resource_name;
  const productName = item.productName ?? item.product_name;
  const isEnabled = item.isEnabled ?? item.is_enabled;

  const rawKey = item.permissionKey ?? item.permission_key ?? item.key;
  if (rawKey) {
    const permissionKey = tryParseCatalogKey(rawKey);
    if (!permissionKey) {
      throw new ValidationError(`Invalid permission key: ${rawKey}`);
    }
    return {
      permissionKey,
      description: item.description ?? permissionKey,
      resourceName,
      productName,
      isEnabled,
    };
  }

  const descKey = item.description != null ? tryParseCatalogKey(item.description) : null;
  if (descKey) {
    return {
      permissionKey: descKey,
      description: String(item.description).trim(),
      resourceName,
      productName,
      isEnabled,
    };
  }

  const productCode = item.productCode ?? item.product_code ?? item.product;
  const resourceInput = item.resourceCode ?? item.resource_code ?? item.resource;
  const actionInput = item.actionCode ?? item.action_code ?? item.action;
  if (productCode && resourceInput != null && actionInput != null) {
    const pc = String(productCode).trim().toLowerCase();
    const rc = slugifyResource(resourceInput);
    const ac = normalizeActionCode(actionInput);
    const permissionKey = `${pc}.${rc}.${ac}`;
    return {
      permissionKey,
      description: item.description ?? permissionKey,
      resourceName: resourceName ?? rc,
      productName,
      isEnabled,
    };
  }

  throw new ValidationError('Invalid permission entry in permissions array');
}

/** Intent: only tbSOAR-style rows use idempotent upsert; camelCase create keeps insert + CONFLICT for other products. */
export function shouldUpsertCatalogPermissionItem(item) {
  if (typeof item === 'string') return true;
  if (!item || typeof item !== 'object') return false;
  if (item.product_code != null || item.resource_code != null || item.action_code != null) {
    return true;
  }
  if (item.permissionKey != null || item.permission_key != null || item.key != null) {
    return true;
  }
  const descKey = item.description != null ? tryParseCatalogKey(item.description) : null;
  if (
    descKey &&
    item.productCode == null &&
    item.resourceCode == null &&
    item.actionCode == null
  ) {
    return true;
  }
  return false;
}