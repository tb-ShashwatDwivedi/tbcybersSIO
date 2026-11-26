import { env } from '../../config/env.js';
import { NotFoundError, ValidationError } from '../../lib/app-error.js';
import { validateProductLicensePayload } from '../../config/license-product-config.js';
import * as licenseRepo from '../../repositories/license.repository.js';
import {
  buildProductLicenseMetadata,
  extractMetadataFromPayload,
  formatProductLicense,
  parseStorageToMB,
} from './license-format.js';
import { assertLicenseDateRange, isWithinLicenseWindow, parseLicenseTimestamp } from '../../lib/license-dates.js';
import { resolveClientIp } from '../../lib/client-ip.js';

function normalizeOptionalDate(value) {
  if (value === undefined) return undefined;
  if (value == null || value === '') return null;
  return value;
}

function isFutureEndDate(endDate) {
  if (!endDate) return false;
  const end = new Date(endDate);
  return !Number.isNaN(end.getTime()) && end > new Date();
}

async function auditFromReq(req, entry) {
  await licenseRepo.insertLicenseAudit({
    tenantId: entry.tenantId,
    productLicenseId: entry.productLicenseId,
    productId: entry.productId,
    action: entry.action,
    performedBy: req.user?.id,
    username: req.user?.username || req.user?.email,
    details: entry.details,
    ipAddress: resolveClientIp(req),
  });
}

export async function listLicenseProducts() {
  const products = await licenseRepo.listProducts();
  return { products };
}

export async function getPlatformLicense(tenantId) {
  const license = await licenseRepo.getLatestPlatformLicense(tenantId);
  if (!license) throw new NotFoundError('Platform license not found');
  const currentAdmins = await licenseRepo.countActiveAdminSeatUsers(tenantId);
  return { license: { ...license, current_admins: Math.max(0, currentAdmins) } };
}

export async function savePlatformLicense(tenantId, body, req) {
  const existing = await licenseRepo.getLatestPlatformLicense(tenantId);
  const license = await licenseRepo.upsertPlatformLicense(tenantId, {
    license_key: body.license_key,
    start_date: body.start_date || new Date(),
    end_date: body.end_date,
    grace_days: body.grace_days,
    max_users: body.max_users,
    max_admins: body.max_admins,
    max_assets: body.max_assets,
    current_users: body.current_users ?? existing?.current_users ?? 0,
    current_admins: body.current_admins ?? existing?.current_admins ?? 0,
    current_assets: body.current_assets ?? existing?.current_assets ?? 0,
    status: body.status || 'active',
    enforcement_mode: body.enforcement_mode,
    metadata: body.metadata,
  });
  await auditFromReq(req, {
    tenantId,
    action: 'SAVE_PLATFORM_LICENSE',
    details: { license_key: license.license_key, status: license.status },
  });
  return { message: 'Platform license saved successfully', license };
}

export async function listAllProductLicenses(tenantId) {
  const rows = await licenseRepo.listProductLicenses(tenantId);
  return {
    licenses: rows.map((row) =>
      formatProductLicense(row, {
        code: row.product_code,
        name: row.product_name,
        legacy_product_id: row.legacy_product_id,
      })
    ),
  };
}

export async function getProductLicense(tenantId, licenseId) {
  const row = await licenseRepo.getProductLicenseById(tenantId, licenseId);
  if (!row) throw new NotFoundError('License not found');
  return {
    license: formatProductLicense(row, {
      code: row.product_code,
      name: row.product_name,
      legacy_product_id: row.legacy_product_id,
    }),
  };
}

async function resolveProductRef(body) {
  if (body.product_id != null) {
    const product = await licenseRepo.findProductByLegacyId(Number(body.product_id));
    if (!product) throw new ValidationError('Unknown product_id');
    return product;
  }
  if (body.product_code) {
    const products = await licenseRepo.listProducts();
    const product = products.find((p) => p.code === String(body.product_code).toLowerCase());
    if (!product) throw new ValidationError('Unknown product_code');
    return product;
  }
  throw new ValidationError('product_id or product_code is required');
}

export async function createProductLicense(tenantId, body, req) {
  const product = await resolveProductRef(body);
  assertLicenseDateRange(body.start_date || new Date(), body.end_date);
  validateProductLicensePayload(
    product.legacy_product_id,
    product.name,
    product.code,
    body
  );
  const storageMB =
    body.storage_value != null && body.storage_value !== '' ? parseStorageToMB(body.storage_value) : 0;
  const metadata = buildProductLicenseMetadata(body);
  const defaultStatus = env.defaultProductLicenseStatus || 'issued';
  const startDate = body.start_date != null && body.start_date !== '' ? parseLicenseTimestamp(body.start_date, 'start_date') : new Date();
  const endDate = parseLicenseTimestamp(body.end_date, 'end_date');
  const row = await licenseRepo.insertProductLicense(tenantId, {
    product_id: product.id,
    license_key: body.license_key,
    start_date: startDate,
    end_date: endDate,
    grace_days: body.grace_days,
    status: body.status || defaultStatus,
    enforcement_mode: body.enforcement_mode,
    eps_value: body.eps_value,
    storage_value: storageMB,
    max_assets: body.max_assets,
    metadata,
    support_start_date: normalizeOptionalDate(body.support_start_date),
    support_end_date: normalizeOptionalDate(body.support_end_date),
    domain_name: body.domain_name,
  });
  const formatted = formatProductLicense(row, product);
  await auditFromReq(req, {
    tenantId,
    productLicenseId: row.id,
    productId: product.id,
    action: 'CREATE_PRODUCT_LICENSE',
    details: { license_key: row.license_key },
  });
  return { message: 'Product license created successfully', license: formatted };
}

export async function activateProductLicense(tenantId, licenseId, req) {
  const existing = await licenseRepo.getProductLicenseById(tenantId, licenseId);
  if (!existing) throw new NotFoundError('License not found');
  if (!['issued', 'inactive', 'expired'].includes(existing.status)) {
    throw new ValidationError('License is already active or cannot be activated');
  }
  const now = new Date();
  if (new Date(existing.start_date) > now) {
    throw new ValidationError('Cannot activate license before the start date');
  }
  if (new Date(existing.end_date) <= now) {
    throw new ValidationError('Cannot activate license after the end date has passed');
  }
  const updated = await licenseRepo.updateProductLicense(
    tenantId,
    licenseId,
    `status = 'active', warning_sent = false, expiry_notified = false, closure_notified = false`,
    []
  );
  await auditFromReq(req, {
    tenantId,
    productLicenseId: licenseId,
    productId: existing.product_id,
    action: 'ACTIVATE_PRODUCT_LICENSE',
    details: {},
  });
  return {
    message: 'License activated',
    license: formatProductLicense(updated, {
      code: existing.product_code,
      name: existing.product_name,
      legacy_product_id: existing.legacy_product_id,
    }),
  };
}

export async function deactivateProductLicense(tenantId, licenseId, req) {
  const existing = await licenseRepo.getProductLicenseById(tenantId, licenseId);
  if (!existing) throw new NotFoundError('License not found');
  if (!['active', 'validated'].includes(existing.status)) {
    throw new ValidationError('Only active licenses can be deactivated');
  }
  const updated = await licenseRepo.updateProductLicense(
    tenantId,
    licenseId,
    `status = 'inactive'`,
    []
  );
  if (!updated) throw new NotFoundError('License not found or not active');
  await auditFromReq(req, {
    tenantId,
    productLicenseId: licenseId,
    productId: existing?.product_id,
    action: 'DEACTIVATE_PRODUCT_LICENSE',
    details: {},
  });
  return {
    message: 'License deactivated',
    license: formatProductLicense(updated, existing),
  };
}

export async function renewProductLicense(tenantId, licenseId, payload, req) {
  const existing = await licenseRepo.getProductLicenseById(tenantId, licenseId);
  if (!existing) throw new NotFoundError('License not found');
  validateProductLicensePayload(
    existing.legacy_product_id,
    existing.product_name,
    existing.product_code,
    { ...formatProductLicense(existing, existing), ...payload }
  );

  const updates = [];
  const values = [];
  let idx = 1;
  const metadataPatch = extractMetadataFromPayload(payload);

  if (payload.start_date !== undefined) {
    updates.push(`start_date = $${idx++}`);
    values.push(payload.start_date);
  }
  if (payload.end_date !== undefined) {
    updates.push(`end_date = $${idx++}`);
    values.push(payload.end_date);
    if (existing.status === 'expired' && payload.status === undefined && isFutureEndDate(payload.end_date)) {
      updates.push(`status = 'inactive'`);
      updates.push(`warning_sent = false`);
      updates.push(`expiry_notified = false`);
      updates.push(`closure_notified = false`);
      updates.push(`last_grace_email_sent = NULL`);
    }
  }
  if (payload.eps_value !== undefined) {
    updates.push(`eps_value = $${idx++}`);
    values.push(payload.eps_value);
  }
  if (payload.storage_value !== undefined) {
    updates.push(`storage_value = $${idx++}`);
    values.push(parseStorageToMB(payload.storage_value));
  }
  if (payload.status !== undefined) {
    updates.push(`status = $${idx++}`);
    values.push(payload.status);
  }
  const supportStart = normalizeOptionalDate(payload.support_start_date);
  if (supportStart !== undefined) {
    updates.push(`support_start_date = $${idx++}`);
    values.push(supportStart);
  }
  const supportEnd = normalizeOptionalDate(payload.support_end_date);
  if (supportEnd !== undefined) {
    updates.push(`support_end_date = $${idx++}`);
    values.push(supportEnd);
  }
  if (payload.max_assets !== undefined) {
    updates.push(`max_assets = $${idx++}`);
    values.push(payload.max_assets);
    metadataPatch.max_assets = payload.max_assets;
  }
  if (payload.max_users !== undefined) metadataPatch.max_users = payload.max_users;
  if (payload.asset_scope !== undefined) metadataPatch.asset_scope = payload.asset_scope;
  if (Object.keys(metadataPatch).length > 0) {
    updates.push(`metadata = coalesce(metadata, '{}'::jsonb) || $${idx++}::jsonb`);
    values.push(JSON.stringify(metadataPatch));
  }
  if (updates.length === 0) {
    throw new ValidationError('At least one field is required for update');
  }
  updates.push('renewal_count = renewal_count + 1');

  const updated = await licenseRepo.updateProductLicense(tenantId, licenseId, updates.join(', '), values);
  await auditFromReq(req, {
    tenantId,
    productLicenseId: licenseId,
    productId: existing.product_id,
    action: 'UPDATE_PRODUCT_LICENSE',
    details: payload,
  });
  return {
    message: 'License renewed',
    license: formatProductLicense(updated, existing),
  };
}

export async function revokeProductLicense(tenantId, licenseId, reason, req) {
  const existing = await licenseRepo.getProductLicenseById(tenantId, licenseId);
  const updated = await licenseRepo.updateProductLicense(
    tenantId,
    licenseId,
    `status = 'revoked', revoked_reason = $1`,
    [reason || null]
  );
  if (!updated) throw new NotFoundError('License not found');
  await auditFromReq(req, {
    tenantId,
    productLicenseId: licenseId,
    productId: existing?.product_id,
    action: 'REVOKE_PRODUCT_LICENSE',
    details: { reason },
  });
  return { message: 'License revoked', license: formatProductLicense(updated, existing) };
}

export async function expireProductLicense(tenantId, licenseId, req) {
  const existing = await licenseRepo.getProductLicenseById(tenantId, licenseId);
  const updated = await licenseRepo.updateProductLicense(tenantId, licenseId, `status = 'expired'`, []);
  if (!updated) throw new NotFoundError('License not found');
  await auditFromReq(req, {
    tenantId,
    productLicenseId: licenseId,
    productId: existing?.product_id,
    action: 'EXPIRE_PRODUCT_LICENSE',
    details: {},
  });
  return { message: 'License expired', license: formatProductLicense(updated, existing) };
}

export async function validateProductLicense(tenantId, body) {
  const product = await licenseRepo.findProductByLegacyId(Number(body.product_id));
  if (!product) throw new ValidationError('Unknown product_id');
  const rows = await licenseRepo.listProductLicenses(tenantId);
  const match = rows.find(
    (r) =>
      r.license_key === body.license_key &&
      r.product_id === product.id &&
      ['active', 'validated'].includes(r.status) &&
      new Date(r.start_date) <= new Date() &&
      isWithinLicenseWindow(r)
  );
  if (!match) throw new NotFoundError('License not valid, expired, or inactive');
  return {
    valid: true,
    license: formatProductLicense(match, product),
  };
}

export async function listLicenseAudit(tenantId, { limit = 50, offset = 0 }) {
  const logs = await licenseRepo.listLicenseAudit(tenantId, { limit, offset });
  return { logs };
}
