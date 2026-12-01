import * as permissionRepo from '../repositories/permission.repository.js';
import { ValidationError } from './app-error.js';

/** Validates productId against catalog; returns null when omitted unless required. */
export async function resolveProductId(data, { required = false } = {}) {
  const productId = data?.productId ?? data?.product_id ?? null;
  if (!productId) {
    if (required) throw new ValidationError('productId is required');
    return null;
  }
  const products = await permissionRepo.listProducts();
  if (!products.some((p) => p.id === productId)) {
    throw new ValidationError('productId is invalid');
  }
  return productId;
}

function readListProductId(query = {}) {
  const raw = query.productId ?? query.product_id ?? null;
  if (raw === 'null' || raw === 'platform') return 'null';
  return raw || null;
}

/** List endpoints: resolve productId, platform/null, product code, or display name to a catalog UUID or "null". */
export async function resolveListProductFilter(query = {}) {
  const direct = readListProductId(query);
  if (direct) return direct;

  const code = (query.product ?? query.productCode ?? query.product_code ?? '').trim();
  if (code) {
    if (code.toLowerCase() === 'platform' || code.toLowerCase() === 'null') return 'null';
    const byCode = await permissionRepo.findProductByCodeInsensitive(code);
    if (!byCode) throw new ValidationError(`Unknown product code: ${code}`);
    return byCode.id;
  }

  const name = (query.productName ?? query.product_name ?? '').trim();
  if (name) {
    if (name.toLowerCase() === 'platform') return 'null';
    const byName = await permissionRepo.findProductByName(name);
    if (!byName) throw new ValidationError(`Unknown product name: ${name}`);
    return byName.id;
  }

  return null;
}

/** POST /roles/by-permission-keys — catalog display name, case-insensitive exact match. */
export async function resolveProductIdByName(data) {
  const name = String(data?.productName ?? data?.product_name ?? '').trim();
  if (!name) {
    throw new ValidationError('productName is required');
  }
  const product = await permissionRepo.findProductByName(name);
  if (!product) {
    throw new ValidationError(`Unknown product name: ${name}`);
  }
  return product.id;
}
