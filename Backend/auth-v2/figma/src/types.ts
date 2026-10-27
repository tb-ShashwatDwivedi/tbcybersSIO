export type Status = 'active' | 'disabled';
export type IdentitySource = 'AD/LDAP' | 'Local DB' | 'OIDC' | 'SAML';
export type Decision = 'ALLOW' | 'DENY' | 'REQUIRE MFA' | 'REQUIRE APPROVAL';
export type PolicyDecision = 'ALLOW' | 'DENY' | 'REQUIRE MFA' | 'REQUIRE APPROVAL';
export type PolicyControl = 'None' | 'MFA' | 'Approval';
export type ScopeType = 'Tenant' | 'Product' | 'Asset/Object';

export interface User {
  id: string;
  name: string;
  email: string;
  identitySource: IdentitySource;
  externalId: string;
  tenant: string;
  groups: string[];
  profile: string;
  roles: string[];
  status: Status;
  department: string;
  location: string;
  employeeType: string;
  lastActivity: string;
  effectivePermissions: string[];
}

export interface Group {
  id: string;
  name: string;
  description: string;
  members: string[];
  roles: string[];
  source: IdentitySource;
  status: Status;
  attributes: { key: string; value: string }[];
}

export interface Profile {
  id: string;
  name: string;
  description: string;
  users: number;
  groups: string[];
  attributes: { key: string; value: string }[];
  roles: string[];
  status: Status;
}

export interface Permission {
  id: string;
  canonicalId: string;
  product: string;
  resource: string;
  action: string;
  description: string;
  status: Status;
}

export interface Role {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  product: string;
  status: Status;
  scopes: string[];
  policies: string[];
}

export interface Scope {
  id: string;
  name: string;
  type: ScopeType;
  tenant: string;
  product: string;
  objects: string[];
  assignedRoles: string[];
  status: Status;
}

export interface Policy {
  id: string;
  name: string;
  description: string;
  product: string;
  resource: string;
  action: string;
  role: string;
  conditions: { attribute: string; operator: string; value: string }[];
  control: PolicyControl;
  decision: PolicyDecision;
  approver: string;
  approvalLevel: number;
  priority: number;
  status: 'on' | 'off';
}

export interface AuthLog {
  id: string;
  requestId: string;
  timestamp: string;
  user: string;
  tenant: string;
  product: string;
  resource: string;
  action: string;
  role: string;
  permission: string;
  scope: string;
  policy: string;
  conditions: string[];
  decision: Decision;
}

export interface AccessRequest {
  id: string;
  requestId: string;
  requester: string;
  resource: string;
  action: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedAt: string;
  approver: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  details: string;
  tenant: string;
  severity: 'info' | 'warning' | 'critical';
}
