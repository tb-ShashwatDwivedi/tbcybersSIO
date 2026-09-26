import * as scopeRepo from '../repositories/scope.repository.js';
import { NotFoundError, ValidationError } from '../lib/app-error.js';
import { extractPaginatedRows } from '../lib/pagination.js';

export async function listScopes(tenantId, filters) {
  const rows = await scopeRepo.listScopes(tenantId, filters);
  return extractPaginatedRows(rows);
}

export async function getScope(tenantId, scopeId) {
  const scope = await scopeRepo.findById(tenantId, scopeId);
  if (!scope) throw new NotFoundError('Scope not found');
  const assignedRoles = await scopeRepo.getAssignedRoles(tenantId, scopeId);
  return { ...scope, assignedRoles };
}

export async function createScope(tenantId, data) {
  if (!data.name || !data.scopeType) throw new ValidationError('name and scopeType are required');
  const scope = await scopeRepo.createScope(tenantId, data);
  if (data.roleIds) await scopeRepo.setRoleScopes(tenantId, scope.id, data.roleIds);
  return scope;
}

export async function updateScope(tenantId, scopeId, data) {
  const scope = await scopeRepo.updateScope(tenantId, scopeId, data);
  if (!scope) throw new NotFoundError('Scope not found');
  if (data.roleIds) await scopeRepo.setRoleScopes(tenantId, scopeId, data.roleIds);
  return scope;
}

export async function deleteScope(tenantId, scopeId) {
  const deleted = await scopeRepo.deleteScope(tenantId, scopeId);
  if (!deleted) throw new NotFoundError('Scope not found');
}
