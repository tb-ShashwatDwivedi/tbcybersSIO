import * as policyRepo from '../repositories/policy.repository.js';
import { NotFoundError, ValidationError } from '../lib/app-error.js';
import { recordAudit } from './audit.service.js';
import { extractPaginatedRows } from '../lib/pagination.js';

export async function listPolicies(tenantId, filters) {
  const rows = await policyRepo.listPolicies(tenantId, filters);
  return extractPaginatedRows(rows);
}

export async function getPolicy(tenantId, policyId) {
  const policy = await policyRepo.findById(tenantId, policyId);
  if (!policy) throw new NotFoundError('Policy not found');
  return policy;
}

export async function createPolicy(tenantId, data, req) {
  if (!data.name || !data.effect) throw new ValidationError('name and effect are required');
  const policy = await policyRepo.createPolicy(tenantId, data);

  await recordAudit({
    tenantId,
    eventType: 'POLICY_CREATED',
    targetPolicyId: policy.id,
    resourceCode: 'policy',
    actionCode: 'create',
  }, req);

  return policy;
}

export async function updatePolicy(tenantId, policyId, data, req) {
  const policy = await policyRepo.updatePolicy(tenantId, policyId, data);
  if (!policy) throw new NotFoundError('Policy not found');

  await recordAudit({
    tenantId,
    eventType: 'POLICY_UPDATED',
    targetPolicyId: policyId,
    resourceCode: 'policy',
    actionCode: 'update',
  }, req);

  return policy;
}

export async function deletePolicy(tenantId, policyId, req) {
  const deleted = await policyRepo.softDeletePolicy(tenantId, policyId);
  if (!deleted) throw new NotFoundError('Policy not found');

  await recordAudit({
    tenantId,
    eventType: 'POLICY_DELETED',
    targetPolicyId: policyId,
    resourceCode: 'policy',
    actionCode: 'delete',
  }, req);
}
