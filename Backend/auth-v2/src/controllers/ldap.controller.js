import * as ldapProviderService from '../services/ldap-provider.service.js';
import { isLdapEnabled } from '../config/ldap-registry.js';
import { sendSuccess } from '../lib/http-response.js';
import { getScopedTenantId } from '../lib/tenant-scope.js';

export async function listProviders(req, res) {
  const data = await ldapProviderService.listProviders(getScopedTenantId(req));
  return sendSuccess(res, { ...data, ldapConfigured: isLdapEnabled() });
}

export async function getProvider(req, res) {
  const data = await ldapProviderService.getProvider(getScopedTenantId(req), req.params.id);
  return sendSuccess(res, data);
}

export async function createProvider(req, res) {
  const data = await ldapProviderService.createProvider(
    getScopedTenantId(req),
    req.body,
    req
  );
  return sendSuccess(res, data, 201);
}

export async function updateProvider(req, res) {
  const data = await ldapProviderService.updateProvider(
    getScopedTenantId(req),
    req.params.id,
    req.body,
    req
  );
  return sendSuccess(res, data);
}

export async function deleteProvider(req, res) {
  await ldapProviderService.deleteProvider(getScopedTenantId(req), req.params.id, req);
  return sendSuccess(res, { deleted: true });
}

export async function syncProvider(req, res) {
  const data = await ldapProviderService.syncProvider(
    getScopedTenantId(req),
    req.params.id,
    req
  );
  return sendSuccess(res, data);
}

export async function testConnectionDraft(req, res) {
  const data = await ldapProviderService.testConnectionFromBody(
    getScopedTenantId(req),
    req.body
  );
  return sendSuccess(res, data);
}

export async function testConnectionProvider(req, res) {
  const data = await ldapProviderService.testConnectionForProvider(
    getScopedTenantId(req),
    req.params.id,
    req.body
  );
  return sendSuccess(res, data);
}
