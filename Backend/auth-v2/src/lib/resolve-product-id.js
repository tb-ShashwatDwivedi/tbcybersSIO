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

export function readListProductId(query = {}) {
  const raw = query.productId ?? query.product_id ?? null;
  if (raw === 'null' || raw === 'platform') return 'null';
  return raw || null;
}
