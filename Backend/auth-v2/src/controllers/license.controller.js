import { getScopedTenantId } from '../lib/tenant-scope.js';
import { sendSuccess } from '../lib/http-response.js';
import { ValidationError } from '../lib/app-error.js';
import * as licenseService from '../services/license/license.service.js';
import { checkProductAccess } from '../services/license/license-enforcement.service.js';

function tenantIdFromReq(req) {
  return getScopedTenantId(req);
}

export async function checkProduct(req, res) {
  const productId = Number(req.query.productId);
  if (!Number.isInteger(productId)) {
    throw new ValidationError('productId is required');
  }
  // Session tenant only — gateway enforcement must not follow a tenantId query.
  const data = await checkProductAccess(req.tenantId, productId);
  return sendSuccess(res, data);
}

export async function listProducts(req, res) {
  const data = await licenseService.listLicenseProducts();
  return sendSuccess(res, data);
}

export async function getPlatform(req, res) {
  const data = await licenseService.getPlatformLicense(tenantIdFromReq(req));
  return sendSuccess(res, data);
}

export async function savePlatform(req, res) {
  const data = await licenseService.savePlatformLicense(tenantIdFromReq(req), req.body, req);
  return sendSuccess(res, data, 201);
}

export async function listLicenses(req, res) {
  const data = await licenseService.listAllProductLicenses(tenantIdFromReq(req));
  return sendSuccess(res, data);
}

export async function listMyLicenses(req, res) {
  const data = await licenseService.listAllProductLicenses(tenantIdFromReq(req));
  const active = {
    licenses: (data.licenses || []).filter((l) => l.status === 'active' || l.status === 'validated'),
  };
  return sendSuccess(res, active);
}

export async function getLicense(req, res) {
  const data = await licenseService.getProductLicense(tenantIdFromReq(req), req.params.id);
  return sendSuccess(res, data);
}

export async function createProductLicense(req, res) {
  const data = await licenseService.createProductLicense(tenantIdFromReq(req), req.body, req);
  return sendSuccess(res, data, 201);
}

export async function activate(req, res) {
  const data = await licenseService.activateProductLicense(tenantIdFromReq(req), req.params.id, req);
  return sendSuccess(res, data);
}

export async function deactivate(req, res) {
  const data = await licenseService.deactivateProductLicense(tenantIdFromReq(req), req.params.id, req);
  return sendSuccess(res, data);
}

export async function renew(req, res) {
  const data = await licenseService.renewProductLicense(
    tenantIdFromReq(req),
    req.params.id,
    req.body,
    req
  );
  return sendSuccess(res, data);
}

export async function revoke(req, res) {
  const data = await licenseService.revokeProductLicense(
    tenantIdFromReq(req),
    req.params.id,
    req.body?.reason,
    req
  );
  return sendSuccess(res, data);
}

export async function expire(req, res) {
  const data = await licenseService.expireProductLicense(tenantIdFromReq(req), req.params.id, req);
  return sendSuccess(res, data);
}

export async function validate(req, res) {
  const data = await licenseService.validateProductLicense(tenantIdFromReq(req), req.body);
  return sendSuccess(res, data);
}

export async function audit(req, res) {
  const limit = Math.min(parseInt(req.query.limit ?? '50', 10) || 50, 200);
  const offset = Math.max(parseInt(req.query.offset ?? '0', 10) || 0, 0);
  const data = await licenseService.listLicenseAudit(tenantIdFromReq(req), { limit, offset });
  return sendSuccess(res, data);
}
