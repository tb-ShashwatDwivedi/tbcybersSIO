import type {
  User, Group, Profile, Permission, Role, Scope, Policy, AuthLog, AccessRequest, AuditEntry
} from '../types';

export const tenants = ['Acme Corp', 'Globex Inc', 'Initech', 'Umbrella LLC'];

export const products = [
  'tbSIEM', 'tbSOAR', 'tbPAM', 'tbIAM', 'tbNAC', 'tbVA', 'tbPatchManager'
];

export const resources = [
  'Alert', 'Incident', 'Playbook', 'Connection', 'Credential',
  'Endpoint', 'Scan', 'Patch', 'User', 'Role', 'Policy', 'Scope'
];

export const actions = [
  'READ', 'UPDATE', 'DELETE', 'CREATE', 'EXECUTE', 'APPROVE',
  'CONNECT', 'ROTATE', 'ISOLATE', 'DEPLOY', 'ROLLBACK'
];

export const permissions: Permission[] = [
  { id: 'p1', canonicalId: 'tbsiem.alert.read', product: 'tbSIEM', resource: 'Alert', action: 'READ', description: 'View SIEM alerts', status: 'active' },
  { id: 'p2', canonicalId: 'tbsiem.alert.update', product: 'tbSIEM', resource: 'Alert', action: 'UPDATE', description: 'Update SIEM alerts', status: 'active' },
  { id: 'p3', canonicalId: 'tbsiem.alert.delete', product: 'tbSIEM', resource: 'Alert', action: 'DELETE', description: 'Delete SIEM alerts', status: 'active' },
  { id: 'p4', canonicalId: 'tbsoar.incident.read', product: 'tbSOAR', resource: 'Incident', action: 'READ', description: 'View SOAR incidents', status: 'active' },
  { id: 'p5', canonicalId: 'tbsoar.incident.update', product: 'tbSOAR', resource: 'Incident', action: 'UPDATE', description: 'Update SOAR incidents', status: 'active' },
  { id: 'p6', canonicalId: 'tbsoar.playbook.execute', product: 'tbSOAR', resource: 'Playbook', action: 'EXECUTE', description: 'Execute SOAR playbooks', status: 'active' },
  { id: 'p7', canonicalId: 'tbsoar.playbook.approve', product: 'tbSOAR', resource: 'Playbook', action: 'APPROVE', description: 'Approve SOAR playbooks', status: 'active' },
  { id: 'p8', canonicalId: 'tbpam.connection.read', product: 'tbPAM', resource: 'Connection', action: 'READ', description: 'View PAM connections', status: 'active' },
  { id: 'p9', canonicalId: 'tbpam.connection.connect', product: 'tbPAM', resource: 'Connection', action: 'CONNECT', description: 'Connect to PAM resources', status: 'active' },
  { id: 'p10', canonicalId: 'tbpam.connection.create', product: 'tbPAM', resource: 'Connection', action: 'CREATE', description: 'Create PAM connections', status: 'active' },
  { id: 'p11', canonicalId: 'tbpam.credential.rotate', product: 'tbPAM', resource: 'Credential', action: 'ROTATE', description: 'Rotate PAM credentials', status: 'active' },
  { id: 'p12', canonicalId: 'tbnac.endpoint.read', product: 'tbNAC', resource: 'Endpoint', action: 'READ', description: 'View NAC endpoints', status: 'active' },
  { id: 'p13', canonicalId: 'tbnac.endpoint.isolate', product: 'tbNAC', resource: 'Endpoint', action: 'ISOLATE', description: 'Isolate NAC endpoints', status: 'active' },
  { id: 'p14', canonicalId: 'tbva.scan.read', product: 'tbVA', resource: 'Scan', action: 'READ', description: 'View VA scans', status: 'active' },
  { id: 'p15', canonicalId: 'tbva.scan.execute', product: 'tbVA', resource: 'Scan', action: 'EXECUTE', description: 'Execute VA scans', status: 'active' },
  { id: 'p16', canonicalId: 'tbpatchmanager.patch.read', product: 'tbPatchManager', resource: 'Patch', action: 'READ', description: 'View patches', status: 'active' },
  { id: 'p17', canonicalId: 'tbpatchmanager.patch.deploy', product: 'tbPatchManager', resource: 'Patch', action: 'DEPLOY', description: 'Deploy patches', status: 'active' },
  { id: 'p18', canonicalId: 'tbpatchmanager.patch.rollback', product: 'tbPatchManager', resource: 'Patch', action: 'ROLLBACK', description: 'Rollback patches', status: 'active' },
];

export const scopes: Scope[] = [
  { id: 's1', name: 'SOC-East', type: 'Asset/Object', tenant: 'Acme Corp', product: 'tbSIEM', objects: ['Server-001', 'Server-002', 'Server-003', 'Server-004', 'Server-005'], assignedRoles: ['SOC_ANALYST'], status: 'active' },
  { id: 's2', name: 'PAM-Prod', type: 'Asset/Object', tenant: 'Acme Corp', product: 'tbPAM', objects: ['DB-Cluster-01', 'DB-Cluster-02', 'App-Server-01'], assignedRoles: ['IT_ADMIN'], status: 'active' },
  { id: 's3', name: 'VA-India', type: 'Product', tenant: 'Acme Corp', product: 'tbVA', objects: ['All VA Targets'], assignedRoles: ['AUDITOR'], status: 'active' },
  { id: 's4', name: 'Patch-Prod', type: 'Product', tenant: 'Acme Corp', product: 'tbPatchManager', objects: ['All Patch Targets'], assignedRoles: ['PATCH_ADMIN'], status: 'active' },
  { id: 's5', name: 'SOC-West', type: 'Asset/Object', tenant: 'Globex Inc', product: 'tbSIEM', objects: ['WS-001', 'WS-002', 'WS-003'], assignedRoles: ['SOC_ANALYST'], status: 'active' },
  { id: 's6', name: 'NAC-Global', type: 'Tenant', tenant: 'Acme Corp', product: 'tbNAC', objects: ['All Endpoints'], assignedRoles: ['IT_ADMIN'], status: 'active' },
];

export const roles: Role[] = [
  { id: 'r1', name: 'SUPER_ADMIN', description: 'Full system access', permissions: permissions.map(p => p.id), product: 'All', status: 'active', scopes: ['s1', 's2', 's3', 's4', 's5', 's6'], policies: ['pol2'] },
  { id: 'r2', name: 'SOC_ANALYST', description: 'Security Operations Analyst', permissions: ['p1', 'p2', 'p4', 'p5', 'p6'], product: 'tbSOAR', status: 'active', scopes: ['s1', 's5'], policies: ['pol1'] },
  { id: 'r3', name: 'AUDITOR', description: 'Read-only audit access', permissions: ['p1', 'p4', 'p8', 'p12', 'p14', 'p16'], product: 'All', status: 'active', scopes: ['s3'], policies: [] },
  { id: 'r4', name: 'PATCH_ADMIN', description: 'Patch management administrator', permissions: ['p16', 'p17', 'p18'], product: 'tbPatchManager', status: 'active', scopes: ['s4'], policies: ['pol3'] },
  { id: 'r5', name: 'IT_ADMIN', description: 'IT Infrastructure Admin', permissions: ['p9', 'p10', 'p11', 'p12', 'p13'], product: 'tbPAM', status: 'active', scopes: ['s2', 's6'], policies: [] },
  { id: 'r6', name: 'INCIDENT_RESPONDER', description: 'Incident response team', permissions: ['p1', 'p2', 'p4', 'p5', 'p6', 'p7'], product: 'tbSOAR', status: 'active', scopes: ['s1'], policies: ['pol1'] },
];

export const groups: Group[] = [
  { id: 'g1', name: 'SOC-Analysts', description: 'Security Operations Center analysts', members: ['John Smith', 'Ravi Kumar', 'Amit Sharma'], roles: ['SOC_ANALYST', 'INCIDENT_RESPONDER'], source: 'AD/LDAP', status: 'active', attributes: [{ key: 'Department', value: 'Security' }, { key: 'Shift', value: '24x7' }] },
  { id: 'g2', name: 'IT-Admins', description: 'IT infrastructure administrators', members: ['Ravi Kumar', 'Sarah Chen'], roles: ['IT_ADMIN'], source: 'AD/LDAP', status: 'active', attributes: [{ key: 'Department', value: 'IT' }, { key: 'Access Level', value: 'Elevated' }] },
  { id: 'g3', name: 'Auditors', description: 'Compliance and audit team', members: ['Amit Sharma', 'Lisa Wang'], roles: ['AUDITOR'], source: 'Local DB', status: 'active', attributes: [{ key: 'Department', value: 'Compliance' }, { key: 'Access Level', value: 'Read-Only' }] },
  { id: 'g4', name: 'Patch-Team', description: 'Patch deployment team', members: ['John Smith', 'Marcus Lee'], roles: ['PATCH_ADMIN'], source: 'OIDC', status: 'active', attributes: [{ key: 'Department', value: 'IT' }, { key: 'Shift', value: 'Business Hours' }] },
];

export const profiles: Profile[] = [
  { id: 'pr1', name: 'SOC Profile', description: 'Security operations center profile', users: 24, groups: ['SOC-Analysts'], attributes: [{ key: 'Department', value: 'Security' }, { key: 'Location', value: 'Delhi' }, { key: 'Employee Type', value: 'Internal' }, { key: 'Risk Level', value: 'Medium' }, { key: 'Shift', value: '24x7' }], roles: ['SOC_ANALYST'], status: 'active' },
  { id: 'pr2', name: 'IT Profile', description: 'IT infrastructure profile', users: 18, groups: ['IT-Admins'], attributes: [{ key: 'Department', value: 'IT' }, { key: 'Location', value: 'Mumbai' }, { key: 'Employee Type', value: 'Internal' }, { key: 'Risk Level', value: 'High' }], roles: ['IT_ADMIN'], status: 'active' },
  { id: 'pr3', name: 'Auditor Profile', description: 'Compliance audit profile', users: 12, groups: ['Auditors'], attributes: [{ key: 'Department', value: 'Compliance' }, { key: 'Location', value: 'Bangalore' }, { key: 'Employee Type', value: 'Internal' }, { key: 'Risk Level', value: 'Low' }], roles: ['AUDITOR'], status: 'active' },
  { id: 'pr4', name: 'Patch Profile', description: 'Patch management profile', users: 5, groups: ['Patch-Team'], attributes: [{ key: 'Department', value: 'IT' }, { key: 'Location', value: 'Delhi' }, { key: 'Employee Type', value: 'Internal' }, { key: 'Risk Level', value: 'Medium' }], roles: ['PATCH_ADMIN'], status: 'disabled' },
];

export const users: User[] = [
  {
    id: 'USR-001', name: 'John Smith', email: 'john.smith@company.com', identitySource: 'AD/LDAP', externalId: 'john.smith',
    tenant: 'Acme Corp', groups: ['SOC-Analysts', 'Patch-Team'], profile: 'SOC Profile', roles: ['SOC_ANALYST', 'INCIDENT_RESPONDER'],
    status: 'active', department: 'Security', location: 'Delhi', employeeType: 'Internal', lastActivity: '2026-09-17 10:42',
    effectivePermissions: ['tbsiem.alert.read', 'tbsiem.alert.update', 'tbsoar.incident.read', 'tbsoar.incident.update', 'tbsoar.playbook.execute', 'tbpatchmanager.patch.read', 'tbpatchmanager.patch.deploy', 'tbpatchmanager.patch.rollback']
  },
  {
    id: 'USR-002', name: 'Ravi Kumar', email: 'ravi.kumar@company.com', identitySource: 'Local DB', externalId: 'ravi.kumar',
    tenant: 'Acme Corp', groups: ['SOC-Analysts', 'IT-Admins'], profile: 'IT Profile', roles: ['IT_ADMIN', 'SOC_ANALYST'],
    status: 'active', department: 'IT', location: 'Mumbai', employeeType: 'Internal', lastActivity: '2026-09-17 10:38',
    effectivePermissions: ['tbpam.connection.connect', 'tbpam.connection.create', 'tbpam.credential.rotate', 'tbnac.endpoint.read', 'tbnac.endpoint.isolate', 'tbsiem.alert.read', 'tbsoar.incident.read']
  },
  {
    id: 'USR-003', name: 'Amit Sharma', email: 'amit.sharma@company.com', identitySource: 'OIDC', externalId: 'amit.sharma',
    tenant: 'Acme Corp', groups: ['SOC-Analysts', 'Auditors'], profile: 'Auditor Profile', roles: ['AUDITOR'],
    status: 'disabled', department: 'Compliance', location: 'Bangalore', employeeType: 'Internal', lastActivity: '2026-09-15 16:20',
    effectivePermissions: ['tbsiem.alert.read', 'tbsoar.incident.read', 'tbpam.connection.read', 'tbnac.endpoint.read', 'tbva.scan.read', 'tbpatchmanager.patch.read']
  },
  {
    id: 'USR-004', name: 'Sarah Chen', email: 'sarah.chen@company.com', identitySource: 'SAML', externalId: 'sarah.chen',
    tenant: 'Globex Inc', groups: ['IT-Admins'], profile: 'IT Profile', roles: ['IT_ADMIN'],
    status: 'active', department: 'IT', location: 'Singapore', employeeType: 'Internal', lastActivity: '2026-09-17 09:15',
    effectivePermissions: ['tbpam.connection.connect', 'tbpam.connection.create', 'tbpam.credential.rotate', 'tbnac.endpoint.read', 'tbnac.endpoint.isolate']
  },
  {
    id: 'USR-005', name: 'Marcus Lee', email: 'marcus.lee@company.com', identitySource: 'AD/LDAP', externalId: 'marcus.lee',
    tenant: 'Acme Corp', groups: ['Patch-Team'], profile: 'Patch Profile', roles: ['PATCH_ADMIN'],
    status: 'active', department: 'IT', location: 'Delhi', employeeType: 'Contractor', lastActivity: '2026-09-17 08:50',
    effectivePermissions: ['tbpatchmanager.patch.read', 'tbpatchmanager.patch.deploy', 'tbpatchmanager.patch.rollback']
  },
  {
    id: 'USR-006', name: 'Lisa Wang', email: 'lisa.wang@company.com', identitySource: 'AD/LDAP', externalId: 'lisa.wang',
    tenant: 'Acme Corp', groups: ['Auditors'], profile: 'Auditor Profile', roles: ['AUDITOR', 'SUPER_ADMIN'],
    status: 'active', department: 'Compliance', location: 'Tokyo', employeeType: 'Internal', lastActivity: '2026-09-17 10:31',
    effectivePermissions: ['tbsiem.alert.read', 'tbsoar.incident.read', 'tbpam.connection.read', 'tbnac.endpoint.read', 'tbva.scan.read', 'tbpatchmanager.patch.read', 'tbsoar.playbook.execute']
  },
  {
    id: 'USR-007', name: 'David Park', email: 'david.park@company.com', identitySource: 'OIDC', externalId: 'david.park',
    tenant: 'Initech', groups: ['SOC-Analysts'], profile: 'SOC Profile', roles: ['SOC_ANALYST'],
    status: 'active', department: 'Security', location: 'Seoul', employeeType: 'Internal', lastActivity: '2026-09-16 14:22',
    effectivePermissions: ['tbsiem.alert.read', 'tbsiem.alert.update', 'tbsoar.incident.read', 'tbsoar.incident.update', 'tbsoar.playbook.execute']
  },
];

export const policies: Policy[] = [
  {
    id: 'pol1', name: 'High Risk Playbook Protection', description: 'Require approval before executing high-risk playbooks',
    product: 'tbSOAR', resource: 'Playbook', action: 'EXECUTE', role: 'SOC_ANALYST',
    conditions: [{ attribute: 'Playbook Risk', operator: 'equals', value: 'High' }, { attribute: 'Environment', operator: 'equals', value: 'Production' }, { attribute: 'User Location', operator: 'not equals', value: 'Corporate Network' }],
    control: 'Approval', decision: 'REQUIRE APPROVAL', approver: 'Security Manager', approvalLevel: 1, priority: 10, status: 'on'
  },
  {
    id: 'pol2', name: 'Admin MFA Enforcement', description: 'Require MFA for admin access from external networks',
    product: 'All', resource: 'Admin', action: 'EXECUTE', role: 'SUPER_ADMIN',
    conditions: [{ attribute: 'Network', operator: 'equals', value: 'External' }],
    control: 'MFA', decision: 'REQUIRE MFA', approver: '', approvalLevel: 0, priority: 20, status: 'on'
  },
  {
    id: 'pol3', name: 'Production Patch Restriction', description: 'Require approval for production patch deployment',
    product: 'tbPatchManager', resource: 'Patch', action: 'DEPLOY', role: 'PATCH_ADMIN',
    conditions: [{ attribute: 'Environment', operator: 'equals', value: 'Production' }],
    control: 'Approval', decision: 'REQUIRE APPROVAL', approver: 'IT Director', approvalLevel: 2, priority: 30, status: 'on'
  },
  {
    id: 'pol4', name: 'Off-Hours Credential Rotation', description: 'Deny credential rotation outside business hours',
    product: 'tbPAM', resource: 'Credential', action: 'ROTATE', role: 'IT_ADMIN',
    conditions: [{ attribute: 'Time of Day', operator: 'not in', value: '09:00-18:00' }],
    control: 'None', decision: 'DENY', approver: '', approvalLevel: 0, priority: 40, status: 'off'
  },
];

export const authLogs: AuthLog[] = [
  { id: 'al1', requestId: 'REQ-20260917-00124', timestamp: '2026-09-17 10:42:31', user: 'John Smith', tenant: 'Acme Corp', product: 'tbSOAR', resource: 'Playbook: block-ip', action: 'EXECUTE', role: 'SOC_ANALYST', permission: 'tbsoar.playbook.execute', scope: 'SOC-East', policy: 'High Risk Playbook Protection', conditions: ['Risk = High', 'Environment = Production'], decision: 'REQUIRE APPROVAL' },
  { id: 'al2', requestId: 'REQ-20260917-00123', timestamp: '2026-09-17 10:38:15', user: 'Ravi Kumar', tenant: 'Acme Corp', product: 'tbPAM', resource: 'Credential: db-admin', action: 'ROTATE', role: 'IT_ADMIN', permission: 'tbpam.credential.rotate', scope: 'PAM-Prod', policy: 'Off-Hours Credential Rotation', conditions: ['Time = 22:38'], decision: 'DENY' },
  { id: 'al3', requestId: 'REQ-20260917-00122', timestamp: '2026-09-17 10:31:08', user: 'Lisa Wang', tenant: 'Acme Corp', product: 'tbVA', resource: 'Scan: full-scan-01', action: 'EXECUTE', role: 'AUDITOR', permission: 'tbva.scan.execute', scope: 'VA-India', policy: 'None', conditions: [], decision: 'ALLOW' },
  { id: 'al4', requestId: 'REQ-20260917-00121', timestamp: '2026-09-17 10:25:42', user: 'John Smith', tenant: 'Acme Corp', product: 'tbSOAR', resource: 'Playbook: isolate-host', action: 'EXECUTE', role: 'SOC_ANALYST', permission: 'tbsoar.playbook.execute', scope: 'SOC-East', policy: 'High Risk Playbook Protection', conditions: ['Risk = Medium'], decision: 'ALLOW' },
  { id: 'al5', requestId: 'REQ-20260917-00120', timestamp: '2026-09-17 09:15:03', user: 'Sarah Chen', tenant: 'Globex Inc', product: 'tbPAM', resource: 'Connection: prod-db-01', action: 'CONNECT', role: 'IT_ADMIN', permission: 'tbpam.connection.connect', scope: 'PAM-Prod', policy: 'Admin MFA Enforcement', conditions: ['Network = External'], decision: 'REQUIRE MFA' },
  { id: 'al6', requestId: 'REQ-20260917-00119', timestamp: '2026-09-17 08:50:27', user: 'Marcus Lee', tenant: 'Acme Corp', product: 'tbPatchManager', resource: 'Patch: KB5034441', action: 'DEPLOY', role: 'PATCH_ADMIN', permission: 'tbpatchmanager.patch.deploy', scope: 'Patch-Prod', policy: 'Production Patch Restriction', conditions: ['Environment = Production'], decision: 'REQUIRE APPROVAL' },
  { id: 'al7', requestId: 'REQ-20260916-00998', timestamp: '2026-09-16 14:22:11', user: 'David Park', tenant: 'Initech', product: 'tbSIEM', resource: 'Alert: SIEM-4412', action: 'READ', role: 'SOC_ANALYST', permission: 'tbsiem.alert.read', scope: 'SOC-West', policy: 'None', conditions: [], decision: 'ALLOW' },
  { id: 'al8', requestId: 'REQ-20260916-00997', timestamp: '2026-09-16 11:05:33', user: 'Ravi Kumar', tenant: 'Acme Corp', product: 'tbNAC', resource: 'Endpoint: WS-015', action: 'ISOLATE', role: 'IT_ADMIN', permission: 'tbnac.endpoint.isolate', scope: 'NAC-Global', policy: 'None', conditions: [], decision: 'ALLOW' },
];

export const accessRequests: AccessRequest[] = [
  { id: 'ar1', requestId: 'REQ-20260917-00124', requester: 'John Smith', resource: 'tbSOAR / Playbook: block-ip', action: 'EXECUTE', reason: 'Block malicious IP detected in SIEM alert SIEM-4412', status: 'pending', submittedAt: '2026-09-17 10:42', approver: 'Security Manager' },
  { id: 'ar2', requestId: 'REQ-20260917-00119', requester: 'Marcus Lee', resource: 'tbPatchManager / Patch: KB5034441', action: 'DEPLOY', reason: 'Critical security patch for production servers', status: 'pending', submittedAt: '2026-09-17 08:50', approver: 'IT Director' },
  { id: 'ar3', requestId: 'REQ-20260917-00120', requester: 'Sarah Chen', resource: 'tbPAM / Connection: prod-db-01', action: 'CONNECT', reason: 'Emergency database maintenance', status: 'approved', submittedAt: '2026-09-17 09:15', approver: 'IT Director' },
  { id: 'ar4', requestId: 'REQ-20260916-00998', requester: 'David Park', resource: 'tbSOAR / Playbook: forensic-capture', action: 'EXECUTE', reason: 'Capture forensic data from compromised endpoint', status: 'rejected', submittedAt: '2026-09-16 14:30', approver: 'Security Manager' },
];

export const auditEntries: AuditEntry[] = [
  { id: 'a1', timestamp: '2026-09-17 10:42:31', actor: 'John Smith', action: 'ACCESS_REQUEST', target: 'tbSOAR / Playbook: block-ip', details: 'Submitted approval request for high-risk playbook execution', tenant: 'Acme Corp', severity: 'warning' },
  { id: 'a2', timestamp: '2026-09-17 09:15:03', actor: 'Sarah Chen', action: 'MFA_CHALLENGE', target: 'tbPAM / Connection: prod-db-01', details: 'MFA challenge issued for external network access', tenant: 'Globex Inc', severity: 'info' },
  { id: 'a3', timestamp: '2026-09-17 08:50:27', actor: 'Marcus Lee', action: 'ACCESS_REQUEST', target: 'tbPatchManager / Patch: KB5034441', details: 'Submitted approval request for production patch deployment', tenant: 'Acme Corp', severity: 'warning' },
  { id: 'a4', timestamp: '2026-09-16 18:45:12', actor: 'Lisa Wang', action: 'ROLE_MODIFIED', target: 'Role: AUDITOR', details: 'Added permission tbsiem.alert.update to AUDITOR role', tenant: 'Acme Corp', severity: 'critical' },
  { id: 'a5', timestamp: '2026-09-16 15:20:08', actor: 'System', action: 'POLICY_EVALUATION', target: 'Policy: Off-Hours Credential Rotation', details: 'Policy disabled by administrator', tenant: 'Acme Corp', severity: 'warning' },
  { id: 'a6', timestamp: '2026-09-16 14:22:11', actor: 'David Park', action: 'ACCESS_GRANTED', target: 'tbSIEM / Alert: SIEM-4412', details: 'Read access granted to SOC analyst', tenant: 'Initech', severity: 'info' },
  { id: 'a7', timestamp: '2026-09-15 16:20:00', actor: 'System', action: 'USER_DISABLED', target: 'User: Amit Sharma', details: 'User account disabled due to policy violation', tenant: 'Acme Corp', severity: 'critical' },
  { id: 'a8', timestamp: '2026-09-15 11:30:45', actor: 'Lisa Wang', action: 'POLICY_CREATED', target: 'Policy: Admin MFA Enforcement', details: 'Created new authorization policy with MFA requirement', tenant: 'Acme Corp', severity: 'info' },
];
