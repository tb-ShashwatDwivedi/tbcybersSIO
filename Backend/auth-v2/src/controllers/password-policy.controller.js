import * as passwordPolicyService from '../services/password-policy.service.js';
import { sendSuccess } from '../lib/http-response.js';
import { getScopedTenantId } from '../lib/tenant-scope.js';

export async function getPasswordPolicy(req, res) {
  const data = await passwordPolicyService.getTenantPasswordPolicy(getScopedTenantId(req));
  return sendSuccess(res, data);
}

export async function updatePasswordPolicy(req, res) {
  const data = await passwordPolicyService.updateTenantPasswordPolicy(
    getScopedTenantId(req),
    req.body,
    req
  );
  return sendSuccess(res, data);
}
