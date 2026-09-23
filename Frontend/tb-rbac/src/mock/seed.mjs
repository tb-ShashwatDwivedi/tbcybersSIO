export const tenants = ["Acme Corp", "Globex Inc", "Initech", "Umbrella LLC"];

export const products = [
  "tbSIEM", "tbSOAR", "tbPAM", "tbIAM", "tbNAC", "tbVA", "tbPatchManager",
];

export const permissions = [
  { id: "tbsiem.alert.read", canonicalId: "tbsiem.alert.read", product: "tbSIEM", resource: "Alert", action: "READ", description: "View SIEM alerts", status: "Active" },
  { id: "tbsiem.alert.update", canonicalId: "tbsiem.alert.update", product: "tbSIEM", resource: "Alert", action: "UPDATE", description: "Update SIEM alerts", status: "Active" },
  { id: "tbsiem.alert.delete", canonicalId: "tbsiem.alert.delete", product: "tbSIEM", resource: "Alert", action: "DELETE", description: "Delete SIEM alerts", status: "Active" },
  { id: "tbsoar.incident.read", canonicalId: "tbsoar.incident.read", product: "tbSOAR", resource: "Incident", action: "READ", description: "View SOAR incidents", status: "Active" },
  { id: "tbsoar.incident.update", canonicalId: "tbsoar.incident.update", product: "tbSOAR", resource: "Incident", action: "UPDATE", description: "Update SOAR incidents", status: "Active" },
  { id: "tbsoar.playbook.execute", canonicalId: "tbsoar.playbook.execute", product: "tbSOAR", resource: "Playbook", action: "EXECUTE", description: "Execute SOAR playbooks", status: "Active" },
  { id: "tbpam.connection.connect", canonicalId: "tbpam.connection.connect", product: "tbPAM", resource: "Connection", action: "CONNECT", description: "Connect to PAM resources", status: "Active" },
  { id: "tbpam.credential.rotate", canonicalId: "tbpam.credential.rotate", product: "tbPAM", resource: "Credential", action: "ROTATE", description: "Rotate PAM credentials", status: "Active" },
  { id: "tbpatchmanager.patch.deploy", canonicalId: "tbpatchmanager.patch.deploy", product: "tbPatchManager", resource: "Patch", action: "DEPLOY", description: "Deploy patches", status: "Active" },
  { id: "tbva.scan.read", canonicalId: "tbva.scan.read", product: "tbVA", resource: "Scan", action: "READ", description: "View VA scans", status: "Active" },
];

export const scopes = [
  { id: "s1", name: "SOC-East", type: "Asset/Object", tenant: "Acme Corp", product: "tbSIEM", objects: ["Server-001", "Server-002", "Server-003"], assignedRoles: ["SOC_ANALYST"], status: "Active" },
  { id: "s2", name: "PAM-Prod", type: "Asset/Object", tenant: "Acme Corp", product: "tbPAM", objects: ["DB-Cluster-01", "App-Server-01"], assignedRoles: ["IT_ADMIN"], status: "Active" },
  { id: "s3", name: "VA-India", type: "Product", tenant: "Acme Corp", product: "tbVA", objects: ["All VA Targets"], assignedRoles: ["AUDITOR"], status: "Active" },
  { id: "s4", name: "NAC-Global", type: "Tenant", tenant: "Acme Corp", product: "tbNAC", objects: ["All Endpoints"], assignedRoles: ["IT_ADMIN"], status: "Active" },
  { id: "s5", name: "Patch-Prod", type: "Product", tenant: "Acme Corp", product: "tbPatchManager", objects: ["All Patch Targets"], assignedRoles: ["PATCH_ADMIN"], status: "Active" },
];

export const roles = [
  { id: "role-1", name: "SUPER_ADMIN", description: "Full system access", permissions: 10, users: 1, groups: 0, scopes: 5, policies: 1, product: "All", status: "Active" },
  { id: "role-2", name: "SOC_ANALYST", description: "Security Operations Analyst", permissions: 5, users: 3, groups: 1, scopes: 2, policies: 1, product: "tbSOAR", status: "Active" },
  { id: "role-3", name: "AUDITOR", description: "Read-only audit access", permissions: 4, users: 2, groups: 1, scopes: 1, policies: 0, product: "All", status: "Active" },
  { id: "role-4", name: "PATCH_ADMIN", description: "Patch management administrator", permissions: 3, users: 1, groups: 1, scopes: 1, policies: 1, product: "tbPatchManager", status: "Active" },
  { id: "role-5", name: "IT_ADMIN", description: "IT Infrastructure Admin", permissions: 5, users: 2, groups: 1, scopes: 2, policies: 0, product: "tbPAM", status: "Active" },
];

export const groups = [
  { id: "g1", name: "SOC-Analysts", description: "Security Operations Center analysts", members: ["John Smith", "Ravi Kumar", "Amit Sharma"], roles: ["SOC_ANALYST"], source: "AD/LDAP", status: "Active", attributes: [{ key: "Department", value: "Security" }] },
  { id: "g2", name: "IT-Admins", description: "IT infrastructure administrators", members: ["Ravi Kumar", "Sarah Chen"], roles: ["IT_ADMIN"], source: "AD/LDAP", status: "Active", attributes: [{ key: "Department", value: "IT" }] },
  { id: "g3", name: "Auditors", description: "Compliance and audit team", members: ["Amit Sharma", "Lisa Wang"], roles: ["AUDITOR"], source: "Local DB", status: "Active", attributes: [{ key: "Department", value: "Compliance" }] },
  { id: "g4", name: "Patch-Team", description: "Patch deployment team", members: ["John Smith", "Marcus Lee"], roles: ["PATCH_ADMIN"], source: "OIDC", status: "Active", attributes: [{ key: "Department", value: "IT" }] },
];

export const profiles = [
  { id: "pr1", name: "SOC Profile", description: "Security operations center profile", users: 24, groups: ["SOC-Analysts"], attributes: [{ key: "Department", value: "Security" }, { key: "Location", value: "Delhi" }], roles: ["SOC_ANALYST"], status: "Active" },
  { id: "pr2", name: "IT Profile", description: "IT infrastructure profile", users: 18, groups: ["IT-Admins"], attributes: [{ key: "Department", value: "IT" }, { key: "Location", value: "Mumbai" }], roles: ["IT_ADMIN"], status: "Active" },
  { id: "pr3", name: "Auditor Profile", description: "Compliance audit profile", users: 12, groups: ["Auditors"], attributes: [{ key: "Department", value: "Compliance" }, { key: "Location", value: "Bangalore" }], roles: ["AUDITOR"], status: "Active" },
  { id: "pr4", name: "Patch Profile", description: "Patch management profile", users: 5, groups: ["Patch-Team"], attributes: [{ key: "Department", value: "IT" }, { key: "Location", value: "Delhi" }], roles: ["PATCH_ADMIN"], status: "Inactive" },
];

export const users = [
  {
    id: "USR-001", name: "John Smith", email: "john.smith@company.com", source: "AD/LDAP",
    groups: ["SOC-Analysts", "Patch-Team"], roles: ["SOC_ANALYST"], role: "SOC_ANALYST",
    tenant: "Acme Corp", status: "Active", lastActivity: "2026-09-17 10:42", profile: "SOC Profile",
  },
  {
    id: "USR-002", name: "Ravi Kumar", email: "ravi.kumar@company.com", source: "Local DB",
    groups: ["SOC-Analysts", "IT-Admins"], roles: ["IT_ADMIN", "SOC_ANALYST"], role: "IT_ADMIN, SOC_ANALYST",
    tenant: "Acme Corp", status: "Active", lastActivity: "2026-09-17 10:38", profile: "IT Profile",
  },
  {
    id: "USR-003", name: "Amit Sharma", email: "amit.sharma@company.com", source: "OIDC",
    groups: ["SOC-Analysts", "Auditors"], roles: ["AUDITOR"], role: "AUDITOR",
    tenant: "Acme Corp", status: "Inactive", lastActivity: "2026-09-15 16:20", profile: "Auditor Profile",
  },
  {
    id: "USR-004", name: "Sarah Chen", email: "sarah.chen@company.com", source: "SAML",
    groups: ["IT-Admins"], roles: ["IT_ADMIN"], role: "IT_ADMIN",
    tenant: "Globex Inc", status: "Active", lastActivity: "2026-09-17 09:15", profile: "IT Profile",
  },
  {
    id: "USR-005", name: "Marcus Lee", email: "marcus.lee@company.com", source: "AD/LDAP",
    groups: ["Patch-Team"], roles: ["PATCH_ADMIN"], role: "PATCH_ADMIN",
    tenant: "Acme Corp", status: "Active", lastActivity: "2026-09-17 08:50", profile: "Patch Profile",
  },
  {
    id: "USR-006", name: "Lisa Wang", email: "lisa.wang@company.com", source: "AD/LDAP",
    groups: ["Auditors"], roles: ["AUDITOR", "SUPER_ADMIN"], role: "AUDITOR, SUPER_ADMIN",
    tenant: "Acme Corp", status: "Active", lastActivity: "2026-09-17 10:31", profile: "Auditor Profile",
  },
];

export const policies = [
  {
    id: "pol1", name: "High Risk Playbook Protection", description: "Require approval before executing high-risk playbooks",
    product: "tbSOAR", resource: "Playbook", action: "EXECUTE", role: "SOC_ANALYST",
    conditions: [{ attribute: "Playbook Risk", operator: "equals", value: "High" }],
    control: "Approval", decision: "REQUIRE APPROVAL", priority: 10, status: "on",
  },
  {
    id: "pol2", name: "Admin MFA Enforcement", description: "Require MFA for admin access from external networks",
    product: "All", resource: "Admin", action: "EXECUTE", role: "SUPER_ADMIN",
    conditions: [{ attribute: "Network", operator: "equals", value: "External" }],
    control: "MFA", decision: "REQUIRE MFA", priority: 20, status: "on",
  },
  {
    id: "pol3", name: "Production Patch Restriction", description: "Require approval for production patch deployment",
    product: "tbPatchManager", resource: "Patch", action: "DEPLOY", role: "PATCH_ADMIN",
    conditions: [{ attribute: "Environment", operator: "equals", value: "Production" }],
    control: "Approval", decision: "REQUIRE APPROVAL", priority: 30, status: "on",
  },
  {
    id: "pol4", name: "Off-Hours Credential Rotation", description: "Deny credential rotation outside business hours",
    product: "tbPAM", resource: "Credential", action: "ROTATE", role: "IT_ADMIN",
    conditions: [{ attribute: "Time of Day", operator: "not in", value: "09:00-18:00" }],
    control: "None", decision: "DENY", priority: 40, status: "off",
  },
];

export const activity = [
  { id: "a1", text: "John Smith requested playbook EXECUTE approval", at: "2026-09-17 10:42", kind: "request" },
  { id: "a2", text: "Sarah Chen hit MFA challenge on PAM connect", at: "2026-09-17 09:15", kind: "mfa" },
  { id: "a3", text: "Marcus Lee submitted production patch request", at: "2026-09-17 08:50", kind: "request" },
  { id: "a4", text: "Lisa Wang modified AUDITOR role permissions", at: "2026-09-16 18:45", kind: "role" },
  { id: "a5", text: "Off-Hours Credential Rotation policy disabled", at: "2026-09-16 15:20", kind: "policy" },
  { id: "a6", text: "Amit Sharma account disabled", at: "2026-09-15 16:20", kind: "user" },
];

export const authLogs = [
  { id: "al1", requestId: "REQ-20260917-00124", timestamp: "2026-09-17 10:42:31", user: "John Smith", tenant: "Acme Corp", product: "tbSOAR", resource: "Playbook: block-ip", action: "EXECUTE", role: "SOC_ANALYST", permission: "tbsoar.playbook.execute", scope: "SOC-East", policy: "High Risk Playbook Protection", conditions: ["Risk = High"], decision: "REQUIRE APPROVAL" },
  { id: "al2", requestId: "REQ-20260917-00123", timestamp: "2026-09-17 10:38:15", user: "Ravi Kumar", tenant: "Acme Corp", product: "tbPAM", resource: "Credential: db-admin", action: "ROTATE", role: "IT_ADMIN", permission: "tbpam.credential.rotate", scope: "PAM-Prod", policy: "Off-Hours Credential Rotation", conditions: ["Time = 22:38"], decision: "DENY" },
  { id: "al3", requestId: "REQ-20260917-00122", timestamp: "2026-09-17 10:31:08", user: "Lisa Wang", tenant: "Acme Corp", product: "tbVA", resource: "Scan: full-scan-01", action: "EXECUTE", role: "AUDITOR", permission: "tbva.scan.execute", scope: "VA-India", policy: "None", conditions: [], decision: "ALLOW" },
  { id: "al4", requestId: "REQ-20260917-00121", timestamp: "2026-09-17 10:25:42", user: "John Smith", tenant: "Acme Corp", product: "tbSOAR", resource: "Playbook: isolate-host", action: "EXECUTE", role: "SOC_ANALYST", permission: "tbsoar.playbook.execute", scope: "SOC-East", policy: "High Risk Playbook Protection", conditions: ["Risk = Medium"], decision: "ALLOW" },
  { id: "al5", requestId: "REQ-20260917-00120", timestamp: "2026-09-17 09:15:03", user: "Sarah Chen", tenant: "Globex Inc", product: "tbPAM", resource: "Connection: prod-db-01", action: "CONNECT", role: "IT_ADMIN", permission: "tbpam.connection.connect", scope: "PAM-Prod", policy: "Admin MFA Enforcement", conditions: ["Network = External"], decision: "REQUIRE MFA" },
  { id: "al6", requestId: "REQ-20260917-00119", timestamp: "2026-09-17 08:50:27", user: "Marcus Lee", tenant: "Acme Corp", product: "tbPatchManager", resource: "Patch: KB5034441", action: "DEPLOY", role: "PATCH_ADMIN", permission: "tbpatchmanager.patch.deploy", scope: "Patch-Prod", policy: "Production Patch Restriction", conditions: ["Environment = Production"], decision: "REQUIRE APPROVAL" },
];

export const accessRequests = [
  { id: "ar1", requestId: "REQ-20260917-00124", requester: "John Smith", resource: "tbSOAR / Playbook: block-ip", action: "EXECUTE", reason: "Block malicious IP detected in SIEM alert", status: "pending", submittedAt: "2026-09-17 10:42", approver: "Security Manager" },
  { id: "ar2", requestId: "REQ-20260917-00119", requester: "Marcus Lee", resource: "tbPatchManager / Patch: KB5034441", action: "DEPLOY", reason: "Critical security patch for production", status: "pending", submittedAt: "2026-09-17 08:50", approver: "IT Director" },
  { id: "ar3", requestId: "REQ-20260917-00120", requester: "Sarah Chen", resource: "tbPAM / Connection: prod-db-01", action: "CONNECT", reason: "Emergency database maintenance", status: "approved", submittedAt: "2026-09-17 09:15", approver: "IT Director" },
  { id: "ar4", requestId: "REQ-20260916-00998", requester: "David Park", resource: "tbSOAR / Playbook: forensic-capture", action: "EXECUTE", reason: "Capture forensic data", status: "rejected", submittedAt: "2026-09-16 14:30", approver: "Security Manager" },
];

export const auditEntries = [
  { id: "a1", timestamp: "2026-09-17 10:42:31", actor: "John Smith", action: "ACCESS_REQUEST", target: "tbSOAR / Playbook: block-ip", details: "Submitted approval request for high-risk playbook", tenant: "Acme Corp", severity: "warning" },
  { id: "a2", timestamp: "2026-09-17 09:15:03", actor: "Sarah Chen", action: "MFA_CHALLENGE", target: "tbPAM / Connection: prod-db-01", details: "MFA challenge issued for external network access", tenant: "Globex Inc", severity: "info" },
  { id: "a3", timestamp: "2026-09-17 08:50:27", actor: "Marcus Lee", action: "ACCESS_REQUEST", target: "tbPatchManager / Patch: KB5034441", details: "Submitted approval for production patch", tenant: "Acme Corp", severity: "warning" },
  { id: "a4", timestamp: "2026-09-16 18:45:12", actor: "Lisa Wang", action: "ROLE_MODIFIED", target: "Role: AUDITOR", details: "Added permission tbsiem.alert.update to AUDITOR", tenant: "Acme Corp", severity: "critical" },
  { id: "a5", timestamp: "2026-09-16 15:20:08", actor: "System", action: "POLICY_EVALUATION", target: "Policy: Off-Hours Credential Rotation", details: "Policy disabled by administrator", tenant: "Acme Corp", severity: "warning" },
  { id: "a6", timestamp: "2026-09-15 16:20:00", actor: "System", action: "USER_DISABLED", target: "User: Amit Sharma", details: "User account disabled due to policy violation", tenant: "Acme Corp", severity: "critical" },
];
