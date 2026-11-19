import { METADATA_FIELDS } from '../../config/license-product-config.js';
import { ValidationError } from '../../lib/app-error.js';

export function parseStorageToMB(value) {
  if (value == null || value === '') return 0;
  if (typeof value === 'number') return value * 1024;
  if (typeof value === 'string') {
    const v = value.toUpperCase().trim();
    if (!v) return 0;
    if (v.endsWith('GB')) return parseInt(v, 10) * 1024;
    if (v.endsWith('MB')) return parseInt(v, 10);
    const asNum = parseInt(v, 10);
    if (!Number.isNaN(asNum)) return asNum * 1024;
  }
  throw new ValidationError('Invalid storage_value format. Use MB or GB.');
}

export function storageMBToGB(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round((n / 1024) * 100) / 100;
}

function parseMetaInt(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function extractMetadataFromPayload(payload = {}) {
  const patch = {};
  for (const field of METADATA_FIELDS) {
    if (payload[field] !== undefined) {
      patch[field] = payload[field];
    }
  }
  return patch;
}

export function buildProductLicenseMetadata(licenseData = {}) {
  const { metadata, max_users, max_assets, asset_scope, ...rest } = licenseData;
  const merged = {
    ...(metadata && typeof metadata === 'object' ? metadata : {}),
    ...extractMetadataFromPayload(rest),
  };
  if (max_users != null) merged.max_users = max_users;
  if (max_assets != null) merged.max_assets = max_assets;
  if (asset_scope != null && asset_scope !== '') merged.asset_scope = asset_scope;
  return merged;
}

export function formatProductLicense(license, product = {}) {
  if (!license) return license;
  const meta = license.metadata && typeof license.metadata === 'object' ? license.metadata : {};
  const formatted = {
    ...license,
    license_id: license.id,
    product_id: product.legacy_product_id ?? license.legacy_product_id ?? null,
    product_name: product.name ?? license.product_name ?? null,
    product_code: product.code ?? license.product_code ?? null,
    storage_value_gb: storageMBToGB(license.storage_value),
    max_users: parseMetaInt(meta.max_users) ?? parseMetaInt(license.max_users),
    max_assets:
      parseMetaInt(meta.max_assets) ?? parseMetaInt(license.max_assets) ?? parseMetaInt(license.max_assets),
    asset_scope: meta.asset_scope ?? license.asset_scope ?? null,
  };
  for (const field of METADATA_FIELDS) {
    if (meta[field] != null) formatted[field] = meta[field];
  }
  return formatted;
}
