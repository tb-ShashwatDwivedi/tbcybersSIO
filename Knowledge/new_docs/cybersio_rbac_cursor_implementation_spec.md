# CyberSIO RBAC & Authorization Layer

## Cursor IDE Implementation Specification

> **Purpose:** This document is the implementation-oriented
> specification for building the CyberSIO Identity, RBAC, ABAC, Policy,
> Scope, Authorization, API Enforcement, and Audit layer.
>
> **Source of truth:** CyberSIO RBAC & Authorization FRS dated
> 10-09-2026 and the provided CyberSIO Identity & Access Architecture
> diagram.

------------------------------------------------------------------------

# 1. Objective

Implement a centralized Identity & Access Management and Authorization
layer for CyberSIO.

The system must:

1.  Authenticate users through:

    -   Local DB
    -   AD/LDAP
    -   OIDC
    -   SAML

2.  Map external identities to CyberSIO users.

3.  Resolve tenant and user context.

4.  Associate users with:

    -   Groups
    -   Profiles
    -   Attributes
    -   Roles

5.  Resolve RBAC permissions.

6.  Represent permissions atomically as:

``` text
Product + Resource + Action
```

Canonical format:

``` text
product.resource.action
```

Example:

``` text
tbsoar.playbook.execute
```

7.  Evaluate resource and scope restrictions.

8.  Evaluate ABAC attributes and business/security policies.

9.  Produce a final authorization decision:

``` text
ALLOW
DENY
MFA
APPROVAL
```

10. Enforce the decision before a protected CyberSIO product resource is
    accessed.

11. Audit authorization-related activity.

------------------------------------------------------------------------

# 2. Architectural Principle

Authentication and authorization MUST remain separate concerns.

``` text
Authentication
    |
    v
Who is the user?
    |
    v
CyberSIO Identity
    |
    v
Authorization
    |
    +--> What can the user do?
    +--> On which resource?
    +--> Within which scope?
    +--> Under which contextual conditions?
```

AD/LDAP, OIDC, SAML, and Local DB establish identity.

The authorization layer determines access.

------------------------------------------------------------------------

# 3. High-Level Architecture

``` text
+----------------------+
|        User          |
| Admin / Analyst /    |
| Operator / Auditor   |
+----------+-----------+
           |
           | Login / API Request
           v
+----------------------+
|   CyberSIO Frontend  |
|      Web / API / CLI |
+----------+-----------+
           |
           | HTTPS
           v
+----------------------+
|      API Gateway     |
|----------------------|
| Routing              |
| Rate Limiting        |
| Token Validation     |
| Tenant Resolution    |
+----------+-----------+
           |
           v
========================================================
                 CYBERSIO IAM / AUTHORIZATION
========================================================

 Stage 1
+------------------------------------------------------+
| Authentication Service                               |
|                                                      |
| Local DB | AD/LDAP | OIDC/SAML IdP                  |
+-------------------------+----------------------------+
                          |
                          v
                  User Authenticated

 Stage 2
+------------------------------------------------------+
| Identity Mapping / JIT Provisioning                  |
|                                                      |
| External Identity                                    |
|        |                                             |
|        v                                             |
| Match Existing User?                                 |
|   Yes -> Map                                         |
|   No  -> JIT Provision                                |
|                                                      |
| Group / Attribute Mapping                            |
+-------------------------+----------------------------+
                          |
                          v
                    CyberSIO User

 Stage 3
+------------------------------------------------------+
| User / Tenant Context                                |
|                                                      |
| Tenant | Groups | Profile | Attributes               |
+-------------------------+----------------------------+
                          |
                          v

 Stage 4
+------------------------------------------------------+
| RBAC                                                 |
|                                                      |
| User                                                  |
|   |                                                  |
|   +--> Groups                                         |
|   +--> Profile                                        |
|          |                                            |
|          v                                            |
|        Roles                                          |
|          |                                            |
|          v                                            |
|      Permissions                                     |
+-------------------------+----------------------------+
                          |
                          v

 Stage 5
+------------------------------------------------------+
| Resource & Scope                                     |
|                                                      |
| Tenant Scope                                         |
| Product Scope                                        |
| Resource Scope                                       |
| Object / Asset Scope                                 |
+-------------------------+----------------------------+
                          |
                          v

 Stage 6
+------------------------------------------------------+
| ABAC Attributes                                      |
|                                                      |
| Subject      Resource       Environment              |
| Department   Criticality    Source IP                |
| Clearance    Environment    Time                     |
| Location     Owner          Device Trust             |
| Team         Classification MFA Status               |
+-------------------------+----------------------------+
                          |
                          v

 Stage 7
+------------------------------------------------------+
| Policy / Authorization Engine                        |
|                                                      |
| RBAC Permission                                      |
|       +                                              |
| Resource / Scope                                     |
|       +                                              |
| ABAC Attributes                                      |
|       +                                              |
| Security / Business Policies                          |
|       |                                              |
|       v                                              |
| Policy Evaluation                                    |
+-------------------------+----------------------------+
                          |
             +------------+------------+------------+
             |            |            |            |
             v            v            v            v
           ALLOW        DENY         MFA        APPROVAL

========================================================

                          |
                          v
                    Product API
                          |
                          v
                 Protected Resource
                          |
                          v
                    Audit Service
```

------------------------------------------------------------------------

# 4. Supported CyberSIO Products

The authorization model must be product-independent and extensible.

Initial products:

``` text
tbSIEM
tbSOAR
tbPAM
tbNAC
tbSyslog
Patch
VA
tbIAM
```

Do NOT hard-code authorization logic separately inside every product.

New products must be able to register:

``` text
Product
    |
    +--> Resources
          |
          +--> Actions
```

without redesigning the authorization model.

------------------------------------------------------------------------

# 5. Core Authorization Model

The fundamental relationship is:

``` text
USER
  |
  +--> GROUP
  |
  +--> PROFILE
  |
  +--> ATTRIBUTES
  |
  v
ROLE
  |
  v
PERMISSIONS
  |
  v
RESOURCE + SCOPE
  |
  v
POLICIES
  |
  v
POLICY / AUTHORIZATION ENGINE
  |
  v
ALLOW / DENY / MFA / APPROVAL
```

Important:

-   Roles are NOT permissions.
-   Roles aggregate permissions.
-   Permissions are atomic.
-   Scope is evaluated separately.
-   RBAC and ABAC work together.
-   Authentication is separate from authorization.
-   Tenant isolation must always be preserved.
-   Authorization decisions must be auditable.

------------------------------------------------------------------------

# 6. Permission Model

A permission consists of:

``` text
Product
Resource
Action
```

Canonical identifier:

``` text
product.resource.action
```

Example:

``` text
tbsoar.playbook.execute
```

## Initial Permission Catalog

  Product   Resource     Actions
  --------- ------------ ------------------------
  tbSIEM    Alert        READ, UPDATE, DELETE
  tbSOAR    Incident     READ, UPDATE
  tbSOAR    Playbook     EXECUTE, APPROVE
  tbPAM     Connection   READ, CONNECT, CREATE
  tbPAM     Credential   ROTATE
  tbNAC     Endpoint     READ, ISOLATE
  tbVA      Scan         READ, EXECUTE
  Patch     Patch        READ, DEPLOY, ROLLBACK

Examples:

``` text
tbsIEM.alert.read
tbsiem.alert.update
tbsiem.alert.delete

tbsoar.incident.read
tbsoar.incident.update

tbsoar.playbook.execute
tbsoar.playbook.approve

tbpam.connection.read
tbpam.connection.connect
tbpam.connection.create

tbpam.credential.rotate

tbnac.endpoint.read
tbnac.endpoint.isolate

tbva.scan.read
tbva.scan.execute

patch.patch.read
patch.patch.deploy
patch.patch.rollback
```

Use normalized lowercase canonical identifiers in APIs and storage.

------------------------------------------------------------------------

# 7. RBAC Design

## User

A CyberSIO user represents the internal identity after authentication
and identity mapping.

A user may have:

-   tenant
-   profile
-   groups
-   attributes
-   roles
-   external identity mappings

## Group

Groups can originate from:

-   Local DB
-   AD/LDAP
-   OIDC claims
-   SAML attributes

Groups may be mapped to CyberSIO roles.

## Profile

A profile represents authorization-related user context.

It may contain:

-   organizational information
-   authorization metadata
-   profile-specific attributes

## Role

A role is a collection of permissions.

Example:

``` text
SOC_ANALYST
    |
    +--> tbsiem.alert.read
    +--> tbsiem.alert.update
    +--> tbsoar.incident.read
    +--> tbsoar.incident.update
```

Do not make:

``` text
SOC_ANALYST
```

a permission.

Correct:

``` text
Role
  -> Permission
```

------------------------------------------------------------------------

# 8. Recommended Data Model

Use a relational model suitable for PostgreSQL.

## tenants

``` text
id
name
slug
status
created_at
updated_at
```

## users

``` text
id
tenant_id
username
email
status
profile_id
created_at
updated_at
```

## external_identities

``` text
id
user_id
provider_type
provider_id
external_subject
external_username
metadata
created_at
updated_at
```

Unique mapping should prevent the same external identity from being
mapped ambiguously.

Recommended uniqueness:

``` text
(provider_type, provider_id, external_subject)
```

------------------------------------------------------------------------

# 9. Groups

## groups

``` text
id
tenant_id
name
description
source
created_at
updated_at
```

## user_groups

``` text
user_id
group_id
```

Recommended unique constraint:

``` text
(user_id, group_id)
```

------------------------------------------------------------------------

# 10. Profiles

## profiles

``` text
id
tenant_id
name
description
attributes
created_at
updated_at
```

## user_profiles

``` text
user_id
profile_id
```

If the application requires exactly one profile per user, enforce that
at the database/application layer.

------------------------------------------------------------------------

# 11. Roles

## roles

``` text
id
tenant_id
name
description
status
created_at
updated_at
```

Examples:

``` text
SOC_ANALYST
SOC_ADMIN
PAM_OPERATOR
PAM_ADMIN
NAC_OPERATOR
VA_OPERATOR
PATCH_OPERATOR
AUDITOR
```

## user_roles

``` text
user_id
role_id
```

## group_roles

``` text
group_id
role_id
```

## profile_roles

``` text
profile_id
role_id
```

The effective roles of a user should be resolved from the supported
identity/group/profile relationships.

------------------------------------------------------------------------

# 12. Permissions

## permissions

``` text
id
product
resource
action
permission_key
description
created_at
updated_at
```

Recommended unique constraint:

``` text
(product, resource, action)
```

Recommended canonical key:

``` text
LOWER(product) || '.' || LOWER(resource) || '.' || LOWER(action)
```

Example:

``` text
tbsoar.playbook.execute
```

------------------------------------------------------------------------

# 13. Role Permissions

## role_permissions

``` text
role_id
permission_id
```

Recommended unique constraint:

``` text
(role_id, permission_id)
```

Effective permission resolution:

``` text
User
  |
  +--> Direct Roles
  +--> Group Roles
  +--> Profile Roles
           |
           v
        Roles
           |
           v
     Role Permissions
           |
           v
 Effective Permissions
```

------------------------------------------------------------------------

# 14. Resource and Scope Model

Permission and scope MUST be separate authorization dimensions.

A valid permission does not automatically mean access to every resource.

Supported scopes:

``` text
Tenant Scope
Product Scope
Resource Scope
Object / Asset Scope
```

Example:

``` text
Permission:
tbpam.connection.connect

Scope:
tenant = tenant-1
product = tbpam
resource = connection
asset_ids = [server-10, server-11]
```

The user can have the permission but still be denied access to:

``` text
server-99
```

if it is outside the user's permitted scope.

------------------------------------------------------------------------

# 15. Scope Data Model

Recommended generic model:

## authorization_scopes

``` text
id
tenant_id
scope_type
product
resource
object_type
object_id
conditions
created_at
updated_at
```

Possible scope types:

``` text
TENANT
PRODUCT
RESOURCE
OBJECT
ASSET
```

Avoid embedding product-specific scope tables into the core
authorization engine unless a product genuinely requires specialized
data.

The core engine should evaluate normalized scope context.

------------------------------------------------------------------------

# 16. ABAC Model

ABAC adds contextual conditions to RBAC.

Use three categories.

## Subject Attributes

``` text
department
clearance
location
team
```

## Resource Attributes

``` text
criticality
environment
owner
classification
```

## Environment Attributes

``` text
source_ip
time
device_trust
mfa_status
```

The architecture should allow additional attributes without changing the
policy engine schema.

Prefer JSONB or a normalized attribute model where appropriate.

------------------------------------------------------------------------

# 17. Policy Model

Policies represent business/security conditions.

A policy can evaluate:

``` text
RBAC permissions
+
Scope
+
Subject attributes
+
Resource attributes
+
Environment attributes
```

A policy may produce:

``` text
ALLOW
DENY
REQUIRE_MFA
REQUIRE_APPROVAL
```

------------------------------------------------------------------------

# 18. Policy Data Model

## policies

``` text
id
tenant_id
name
description
status
priority
effect
conditions
actions
created_at
updated_at
```

Possible effects:

``` text
ALLOW
DENY
MFA
APPROVAL
```

Store conditions in a structured representation.

Example:

``` json
{
  "all": [
    {
      "attribute": "subject.department",
      "operator": "equals",
      "value": "SOC"
    },
    {
      "attribute": "resource.criticality",
      "operator": "in",
      "value": ["HIGH", "CRITICAL"]
    }
  ]
}
```

Do not use arbitrary executable code as policy conditions.

------------------------------------------------------------------------

# 19. Authorization Request

Every protected request should be converted into a normalized
authorization request.

Example:

``` json
{
  "subject": {
    "userId": "user-123",
    "tenantId": "tenant-1",
    "groups": ["SOC-Analysts"],
    "roles": ["SOC_ANALYST"],
    "attributes": {
      "department": "SOC",
      "clearance": "HIGH",
      "location": "DELHI"
    }
  },
  "action": "execute",
  "product": "tbsoar",
  "resource": "playbook",
  "resourceId": "block-ip",
  "scope": {
    "tenantId": "tenant-1",
    "assetId": "endpoint-100"
  },
  "environment": {
    "sourceIp": "10.10.10.10",
    "deviceTrust": "TRUSTED",
    "mfaStatus": true
  }
}
```

------------------------------------------------------------------------

# 20. Authorization Engine

Create a central authorization service/engine.

Conceptually:

``` text
authorize(request)
    |
    +--> Validate identity
    |
    +--> Resolve tenant
    |
    +--> Load user context
    |
    +--> Resolve roles
    |
    +--> Resolve effective permissions
    |
    +--> Match Product/Resource/Action
    |
    +--> Evaluate scope
    |
    +--> Load applicable policies
    |
    +--> Evaluate ABAC
    |
    +--> Determine MFA / Approval
    |
    +--> Produce final decision
    |
    +--> Emit audit event
    |
    v
Decision
```

------------------------------------------------------------------------

# 21. Authorization Decision

Recommended normalized response:

``` json
{
  "decision": "ALLOW",
  "userId": "user-123",
  "tenantId": "tenant-1",
  "permission": "tbsoar.playbook.execute",
  "product": "tbsoar",
  "resource": "playbook",
  "action": "execute",
  "resourceId": "block-ip",
  "scopeMatched": true,
  "policyMatched": true,
  "requiresMfa": false,
  "requiresApproval": false,
  "reason": "Permission, scope and policy checks passed"
}
```

For denial:

``` json
{
  "decision": "DENY",
  "permission": "tbsoar.playbook.execute",
  "reason": "Required permission not assigned"
}
```

For MFA:

``` json
{
  "decision": "MFA",
  "reason": "Policy requires MFA"
}
```

For approval:

``` json
{
  "decision": "APPROVAL",
  "reason": "Policy requires approval"
}
```

------------------------------------------------------------------------

# 22. Evaluation Order

Use a deterministic evaluation pipeline.

Recommended order:

``` text
1. Authentication / Token Validation
2. Tenant Resolution
3. Identity Resolution
4. User Context Loading
5. Role Resolution
6. Permission Resolution
7. Permission Match
8. Resource Resolution
9. Scope Evaluation
10. ABAC Attribute Resolution
11. Policy Evaluation
12. MFA / Approval Evaluation
13. Final Decision
14. Audit
15. Product API Execution
```

If a mandatory earlier check fails, short-circuit where safe.

Example:

``` text
No valid JWT
    -> reject

User not found
    -> DENY

Permission missing
    -> DENY

Tenant mismatch
    -> DENY

Scope mismatch
    -> DENY

Policy requires MFA
    -> MFA

Policy requires approval
    -> APPROVAL

Everything passes
    -> ALLOW
```

------------------------------------------------------------------------

# 23. API Gateway

The API Gateway is responsible for:

``` text
HTTPS
Routing
Rate Limiting
JWT Validation
Tenant Resolution
```

The Gateway should NOT contain the complete authorization business
logic.

Keep authorization in the Authorization Service/Engine.

Flow:

``` text
Client
  |
  v
API Gateway
  |
  +--> Validate JWT
  |
  +--> Resolve tenant
  |
  v
Product API
  |
  v
Authorization Service
  |
  v
Decision
  |
  +--> DENY / MFA / APPROVAL
  |
  +--> ALLOW
          |
          v
     Business Logic
```

------------------------------------------------------------------------

# 24. Product API Enforcement

Every protected product API must enforce authorization before executing
the operation.

Preferred middleware/interceptor pattern:

``` text
HTTP Request
     |
     v
Authentication Middleware
     |
     v
Authorization Middleware
     |
     v
Product Controller
     |
     v
Service
     |
     v
Database / Resource
```

Do not rely only on frontend permission checks.

Frontend checks are for UX.

Backend authorization is the security boundary.

------------------------------------------------------------------------

# 25. Authorization Middleware

Example conceptual API:

``` typescript
authorize({
  product: "tbsoar",
  resource: "playbook",
  action: "execute",
  getResourceContext: async (req) => {
    return {
      resourceId: req.params.playbookId
    };
  }
});
```

Middleware should:

1.  Extract authenticated identity.
2.  Resolve tenant.
3.  Build authorization context.
4.  Call Authorization Service.
5.  Stop request if decision is DENY/MFA/APPROVAL.
6.  Continue only for ALLOW.

------------------------------------------------------------------------

# 26. Example: SOAR Playbook Execution

Request:

``` http
POST /tbsoar/playbooks/block-ip/execute
```

Required permission:

``` text
tbsoar.playbook.execute
```

User example:

``` text
External AD User
      |
      v
SOC-Analysts Group
      |
      v
SOC_ANALYST Role
      |
      +--> tbsiem.alert.read
      +--> tbsiem.alert.update
      +--> tbsoar.incident.read
      +--> tbsoar.incident.update
```

The user does NOT have:

``` text
tbsoar.playbook.execute
```

Therefore:

``` text
DENY
```

Even though the user has:

``` text
tbsoar.incident.read
tbsoar.incident.update
```

Those permissions must not implicitly grant playbook execution.

------------------------------------------------------------------------

# 27. SOAR Playbook Execution With Permission

If:

``` text
tbsoar.playbook.execute
```

is present, continue to:

``` text
Tenant Check
     |
     v
Scope Check
     |
     v
ABAC Check
     |
     v
Policy Check
```

Potential policy conditions:

``` text
Playbook approval required
Target restrictions
Asset eligibility
MFA requirement
Department
Clearance
Device trust
Source IP
Time
```

Possible result:

``` text
ALLOW
DENY
MFA
APPROVAL
```

------------------------------------------------------------------------

# 28. Authentication Flow

The authentication flow is:

``` text
User
 |
 v
CyberSIO Login
 |
 v
Authentication Service
 |
 +--> Local DB
 |
 +--> AD/LDAP
 |
 +--> OIDC
 |
 +--> SAML IdP
 |
 v
User Authenticated
 |
 v
Identity Mapping
 |
 v
CyberSIO User
 |
 v
Create Session
 |
 v
JWT Token
 |
 v
CyberSIO UI
```

Authentication providers should be implemented behind a common
interface.

Conceptually:

``` typescript
interface AuthenticationProvider {
  authenticate(credentials: unknown): Promise<ExternalIdentity>;
}
```

Implementations:

``` text
LocalAuthenticationProvider
LdapAuthenticationProvider
OidcAuthenticationProvider
SamlAuthenticationProvider
```

------------------------------------------------------------------------

# 29. Identity Mapping / JIT Provisioning

After successful external authentication:

``` text
External Identity
       |
       v
Find Existing CyberSIO User
       |
   +---+---+
   |       |
  YES      NO
   |       |
   v       v
 Map      JIT Provision
   |       |
   +---+---+
       |
       v
 CyberSIO User
       |
       v
 Group / Attribute Mapping
```

The mapping must support:

``` text
External Subject
External Username
Email
Groups
Attributes
Provider
Provider Tenant / Issuer
```

JIT provisioning should not silently create unrestricted access.

New users must receive only explicitly configured roles/groups/profile
mappings.

------------------------------------------------------------------------

# 30. JWT Requirements

JWT should contain enough information to establish the authenticated
identity, but avoid putting the complete permission set into the token
unless there is a strong reason.

Recommended claims:

``` json
{
  "sub": "user-123",
  "tenant_id": "tenant-1",
  "session_id": "session-123",
  "auth_provider": "oidc",
  "iat": 0,
  "exp": 0
}
```

Treat the database/authorization service as the source of truth for
current permissions.

This avoids stale permissions remaining valid until token expiration.

------------------------------------------------------------------------

# 31. Tenant Isolation

Tenant isolation is mandatory.

Every authorization evaluation must have tenant context.

At minimum:

``` text
JWT tenant
+
Resolved user tenant
+
Requested resource tenant
```

must be consistent.

Example:

``` text
User tenant = tenant-A
Requested resource tenant = tenant-B
```

Result:

``` text
DENY
```

Never allow a user to access another tenant merely because they possess
a matching permission.

------------------------------------------------------------------------

# 32. Audit Service

Every authorization-related decision should be auditable.

Audit data should support:

``` text
Who
What
When
Tenant
Resource
Action
Decision
Policy
Reason
```

Recommended audit record:

``` json
{
  "timestamp": "2026-09-10T12:00:00Z",
  "tenantId": "tenant-1",
  "userId": "user-123",
  "product": "tbsoar",
  "resource": "playbook",
  "resourceId": "block-ip",
  "action": "execute",
  "permission": "tbsoar.playbook.execute",
  "decision": "ALLOW",
  "policyId": "policy-123",
  "sourceIp": "10.10.10.10"
}
```

Do not log secrets, passwords, credentials, JWTs, or sensitive
authentication material.

------------------------------------------------------------------------

# 33. Audit Architecture

``` text
Product API
     |
     v
Authorization Service
     |
     v
Authorization Decision
     |
     +--------------------+
     |                    |
     v                    v
Product Resource       Audit Service
                           |
                           v
                      Audit Storage
```

Audit should capture both successful and denied authorization attempts
where practical.

------------------------------------------------------------------------

# 34. Suggested Backend Module Structure

Adapt this to the existing CyberSIO backend rather than blindly creating
a parallel architecture.

``` text
src/
├── modules/
│   ├── authentication/
│   │   ├── providers/
│   │   │   ├── local/
│   │   │   ├── ldap/
│   │   │   ├── oidc/
│   │   │   └── saml/
│   │   ├── authentication.service
│   │   └── authentication.controller
│   │
│   ├── identity/
│   │   ├── identity.service
│   │   ├── identity-mapping.service
│   │   └── jit-provisioning.service
│   │
│   ├── tenants/
│   │   └── tenant-context.service
│   │
│   ├── users/
│   │   ├── user.service
│   │   └── profile.service
│   │
│   ├── groups/
│   │   └── group.service
│   │
│   ├── roles/
│   │   ├── role.service
│   │   └── role-assignment.service
│   │
│   ├── permissions/
│   │   ├── permission.service
│   │   └── permission-resolver.service
│   │
│   ├── scopes/
│   │   └── scope.service
│   │
│   ├── policies/
│   │   ├── policy.service
│   │   └── policy-evaluator.service
│   │
│   ├── authorization/
│   │   ├── authorization.service
│   │   ├── authorization-engine.service
│   │   ├── authorization-context.service
│   │   └── authorization-middleware
│   │
│   └── audit/
│       ├── audit.service
│       └── audit.repository
│
├── middleware/
├── guards/
├── common/
└── config/
```

If the current repository already has equivalent modules, reuse them
instead of duplicating functionality.

------------------------------------------------------------------------

# 35. Core Interfaces

## Authorization Service

``` typescript
interface AuthorizationService {
  authorize(
    request: AuthorizationRequest
  ): Promise<AuthorizationDecision>;
}
```

## Authorization Request

``` typescript
interface AuthorizationRequest {
  subject: SubjectContext;
  tenantId: string;
  product: string;
  resource: string;
  action: string;
  resourceId?: string;
  scope?: ScopeContext;
  environment?: EnvironmentContext;
}
```

## Subject Context

``` typescript
interface SubjectContext {
  userId: string;
  tenantId: string;
  groups: string[];
  roles: string[];
  profile?: ProfileContext;
  attributes: Record<string, unknown>;
}
```

## Resource Context

``` typescript
interface ResourceContext {
  product: string;
  resource: string;
  resourceId?: string;
  attributes: Record<string, unknown>;
}
```

## Environment Context

``` typescript
interface EnvironmentContext {
  sourceIp?: string;
  timestamp: string;
  deviceTrust?: string;
  mfaStatus?: boolean;
}
```

## Authorization Decision

``` typescript
type AuthorizationDecisionType =
  | "ALLOW"
  | "DENY"
  | "MFA"
  | "APPROVAL";

interface AuthorizationDecision {
  decision: AuthorizationDecisionType;
  reason: string;
  permission?: string;
  matchedPolicies?: string[];
  scopeMatched?: boolean;
}
```

------------------------------------------------------------------------

# 36. Permission Resolver

The permission resolver should answer:

``` text
Does this user's effective permission set contain:
<Product>.<Resource>.<Action> ?
```

Example:

``` typescript
permissionResolver.hasPermission(
  userId,
  "tbsoar",
  "playbook",
  "execute"
);
```

Internally:

``` text
User
  |
  v
Roles
  |
  v
Role Permissions
  |
  v
Permission Key
  |
  v
tbsoar.playbook.execute
```

Do not implement permission checks using hard-coded conditions such as:

``` typescript
if (user.role === "SOC_ANALYST") ...
```

Use permissions instead.

------------------------------------------------------------------------

# 37. Scope Resolver

The scope resolver must answer:

``` text
Can this subject perform this operation on this resource/object within the current tenant and scope?
```

Example:

``` text
Permission:
tbpam.connection.connect

Requested:
connection = server-99

Allowed scope:
server-10
server-11

Result:
DENY
```

------------------------------------------------------------------------

# 38. Policy Evaluator

The policy evaluator should receive normalized input:

``` text
Subject
Resource
Environment
Permission
Scope
Policies
```

It should evaluate conditions without knowing product-specific business
logic wherever possible.

Example:

``` text
IF
    permission = tbsoar.playbook.execute
AND
    resource.criticality = CRITICAL
AND
    subject.clearance != HIGH
THEN
    DENY
```

Another:

``` text
IF
    action = execute
AND
    resource.type = destructive_playbook
THEN
    APPROVAL
```

------------------------------------------------------------------------

# 39. Policy Precedence

Implement deterministic policy precedence.

Recommended baseline:

``` text
Explicit DENY
    >
Explicit MFA / APPROVAL
    >
Explicit ALLOW
```

However, policy precedence must be configurable and documented rather
than scattered through code.

Never allow ambiguous policy ordering.

Use:

``` text
priority
```

and deterministic tie-breaking.

------------------------------------------------------------------------

# 40. MFA and Approval

MFA and Approval are authorization outcomes, not authentication
providers.

Example:

``` text
Permission exists
        |
        v
Scope valid
        |
        v
Policy says MFA required
        |
        v
MFA
```

Approval:

``` text
Permission exists
        |
        v
Scope valid
        |
        v
Policy says approval required
        |
        v
APPROVAL
        |
        v
Approval workflow
        |
        v
Approved
        |
        v
Re-evaluate / continue
```

Do not treat `APPROVAL` as an immediate `ALLOW`.

------------------------------------------------------------------------

# 41. Frontend Authorization

The frontend may use authorization data to:

-   hide unavailable menu items
-   disable buttons
-   display access state
-   show approval/MFA requirements

But frontend authorization is NOT a security boundary.

Always enforce the same authorization at the backend API.

Example:

``` text
Frontend:
Can user see "Execute Playbook"?
       |
       v
UI decision

Backend:
Can user execute playbook?
       |
       v
Authoritative security decision
```

------------------------------------------------------------------------

# 42. API Examples

## Check Permission

``` http
GET /api/v1/authorization/check
```

Example query:

``` text
product=tbsoar
resource=playbook
action=execute
resourceId=block-ip
```

Response:

``` json
{
  "decision": "ALLOW"
}
```

## Explicit Authorization Endpoint

``` http
POST /api/v1/authorization/evaluate
```

Request:

``` json
{
  "product": "tbsoar",
  "resource": "playbook",
  "action": "execute",
  "resourceId": "block-ip"
}
```

The exact API path can be adapted to the existing CyberSIO API
conventions.

------------------------------------------------------------------------

# 43. Database Constraints

Use database constraints aggressively.

Recommended:

``` text
UNIQUE permissions(product, resource, action)

UNIQUE roles(tenant_id, name)

UNIQUE groups(tenant_id, name)

UNIQUE external_identities(
    provider_type,
    provider_id,
    external_subject
)

UNIQUE user_groups(user_id, group_id)

UNIQUE user_roles(user_id, role_id)

UNIQUE role_permissions(role_id, permission_id)
```

Use foreign keys for all relationships.

Use indexes for authorization lookup paths.

------------------------------------------------------------------------

# 44. Recommended Indexes

At minimum:

``` text
users(tenant_id)
users(email)
users(username)

external_identities(provider_type, provider_id, external_subject)

user_groups(user_id)
user_groups(group_id)

group_roles(group_id)
group_roles(role_id)

user_roles(user_id)
user_roles(role_id)

profile_roles(profile_id)

role_permissions(role_id)
role_permissions(permission_id)

permissions(product, resource, action)

authorization_scopes(tenant_id, product, resource)
```

For PostgreSQL JSONB attributes, add GIN indexes only where query
patterns justify them.

Do not create indexes for every column just because indexes sound
productive. They have a storage and write-performance cost, because
databases too have bills to pay.

------------------------------------------------------------------------

# 45. Caching

Authorization data can be cached carefully.

Good candidates:

``` text
User -> Effective Roles
Role -> Permissions
Permission Catalog
Policy Definitions
```

Redis can be used for caching.

Example:

``` text
authz:user:{tenantId}:{userId}:permissions
```

Cache invalidation must happen when:

``` text
Role assignment changes
Group membership changes
Profile role changes
Role permissions change
Policy changes
User status changes
Tenant authorization configuration changes
```

Never allow stale authorization data to create a security bypass.

When uncertain, prefer correctness over cache hit rate.

------------------------------------------------------------------------

# 46. Security Requirements

Implement:

-   Password hashing using a strong password hashing algorithm for Local
    DB authentication.
-   Secure JWT validation.
-   Token expiration.
-   Secure refresh-token handling if refresh tokens are used.
-   Tenant isolation.
-   Input validation.
-   SQL injection protection.
-   Audit logging.
-   Secret redaction.
-   Rate limiting.
-   Protection against privilege escalation.
-   Protection against horizontal authorization bypass.
-   Protection against cross-tenant access.
-   Deterministic policy evaluation.

Never trust:

``` text
tenant_id
user_id
role
permissions
```

from arbitrary client-provided request bodies.

Derive identity from the authenticated session/token and server-side
context.

------------------------------------------------------------------------

# 47. Horizontal and Vertical Authorization

The implementation must prevent both:

## Horizontal privilege escalation

User A must not access User B's resources merely by changing:

``` text
resourceId
```

Example:

``` http
GET /tbsoar/incidents/INC-100
```

Changing:

``` text
INC-100 -> INC-101
```

must still go through scope and authorization checks.

## Vertical privilege escalation

A low-privileged user must not invoke an admin-only action by directly
calling the API.

Example:

``` text
POST /tbpam/credentials/rotate
```

must require:

``` text
tbpam.credential.rotate
```

------------------------------------------------------------------------

# 48. Fail-Safe Behavior

Authorization should fail closed.

If:

``` text
Authorization service unavailable
Policy cannot be evaluated
Tenant cannot be resolved
Required context cannot be loaded
```

then protected operations should NOT automatically become ALLOW.

Default:

``` text
DENY
```

unless an explicitly designed and audited availability policy says
otherwise.

------------------------------------------------------------------------

# 49. Transaction and Consistency Considerations

Changes to:

``` text
Role
Permission
Role-Permission Mapping
Group-Role Mapping
User-Role Mapping
Policy
Scope
```

should be persisted transactionally.

Example:

``` text
Create Role
    |
    +--> Assign Permissions
    |
    +--> Commit
```

Do not leave partially configured authorization relationships.

------------------------------------------------------------------------

# 50. Audit Event Types

Define standard events:

``` text
AUTHENTICATION_SUCCESS
AUTHENTICATION_FAILURE

IDENTITY_MAPPED
USER_JIT_PROVISIONED

ROLE_CREATED
ROLE_UPDATED
ROLE_DELETED

PERMISSION_CREATED
PERMISSION_UPDATED
PERMISSION_DELETED

ROLE_PERMISSION_ASSIGNED
ROLE_PERMISSION_REMOVED

POLICY_CREATED
POLICY_UPDATED
POLICY_DELETED

AUTHORIZATION_ALLOWED
AUTHORIZATION_DENIED
AUTHORIZATION_MFA_REQUIRED
AUTHORIZATION_APPROVAL_REQUIRED

SCOPE_DENIED
TENANT_ACCESS_DENIED
```

------------------------------------------------------------------------

# 51. Testing Strategy

Implement tests at multiple levels.

## Unit Tests

Test:

``` text
Permission matching
Role resolution
Group-role mapping
Profile-role mapping
Scope evaluation
ABAC operators
Policy evaluation
Decision precedence
Tenant isolation
```

## Integration Tests

Test:

``` text
JWT -> API Gateway -> Authorization Service -> Product API
```

## Security Tests

Test:

``` text
Cross-tenant access
Missing permissions
Modified resource IDs
Forged role claims
Forged tenant claims
Expired JWT
Invalid JWT
Disabled user
Removed role
Removed permission
Scope bypass
Policy bypass
```

## End-to-End Tests

Minimum flows:

``` text
Local login -> API -> ALLOW
LDAP login -> mapping -> API -> ALLOW
OIDC login -> mapping -> API -> ALLOW
SAML login -> mapping -> API -> ALLOW

Missing permission -> DENY
Invalid scope -> DENY
ABAC failure -> DENY
MFA policy -> MFA
Approval policy -> APPROVAL
```

------------------------------------------------------------------------

# 52. Mandatory Acceptance Scenarios

## Scenario 1: Valid RBAC Access

``` text
User:
SOC_ANALYST

Permission:
tbsoar.incident.read

Request:
GET /tbsoar/incidents/123

Scope:
Valid

Policy:
Allows

Expected:
ALLOW
```

## Scenario 2: Missing Permission

``` text
User:
SOC_ANALYST

Permission:
tbsoar.playbook.execute

Not assigned

Request:
POST /tbsoar/playbooks/block-ip/execute

Expected:
DENY
```

## Scenario 3: Permission Exists But Scope Fails

``` text
Permission:
tbpam.connection.connect

Scope:
server-10

Request:
server-99

Expected:
DENY
```

## Scenario 4: ABAC Denial

``` text
Permission:
tbsoar.playbook.execute

Subject clearance:
LOW

Resource classification:
CRITICAL

Policy:
HIGH clearance required

Expected:
DENY
```

## Scenario 5: MFA

``` text
Permission:
tbsoar.playbook.execute

Scope:
Valid

Policy:
MFA required for destructive playbook

Expected:
MFA
```

## Scenario 6: Approval

``` text
Permission:
tbsoar.playbook.execute

Scope:
Valid

Policy:
Approval required

Expected:
APPROVAL
```

## Scenario 7: Cross-Tenant Attempt

``` text
User tenant:
tenant-A

Resource tenant:
tenant-B

Expected:
DENY
```

## Scenario 8: Permission Revocation

``` text
User initially has:
tbsoar.playbook.execute

Permission removed

Next request:
POST /tbsoar/playbooks/block-ip/execute

Expected:
DENY
```

The system must not continue authorizing solely because an old cached
permission exists.

------------------------------------------------------------------------

# 53. Functional Requirement Traceability

The implementation must cover the FRS requirements.

  Area                Requirements
  ------------------- ------------------------------
  Authentication      FR-AUTH-001 to FR-AUTH-004
  Identity / Tenant   FR-ID-001 to FR-ID-004
  Profiles            FR-PROF-001 to FR-PROF-003
  Roles               FR-ROLE-001 to FR-ROLE-005
  Permissions         FR-PERM-001 to FR-PERM-005
  Scope               FR-SCOPE-001 to FR-SCOPE-003
  Policy / ABAC       FR-POL-001 to FR-POL-005
  Decision            FR-DEC-001 to FR-DEC-004
  API                 FR-API-001 to FR-API-004
  Audit               FR-AUD-001 to FR-AUD-003

------------------------------------------------------------------------

# 54. Implementation Rules for Cursor

When implementing this specification in the existing repository:

1.  First inspect the existing codebase.
2.  Identify existing:
    -   authentication
    -   users
    -   tenants
    -   database connection
    -   API gateway/middleware
    -   product APIs
    -   logging
    -   Redis
    -   configuration
3.  Reuse existing infrastructure.
4.  Do not create duplicate database connection layers.
5.  Do not introduce an ORM if the existing project uses raw PostgreSQL
    queries.
6.  Do not rewrite unrelated product functionality.
7.  Keep authorization modular.
8.  Keep authentication separate from authorization.
9.  Do not hard-code roles into product APIs.
10. Do not hard-code product-specific authorization rules into the core
    engine.
11. Use atomic permissions.
12. Enforce authorization on backend APIs.
13. Preserve tenant isolation.
14. Fail closed.
15. Add migrations for all new tables.
16. Add indexes and foreign keys.
17. Add unit, integration, and security tests.
18. Add audit events.
19. Keep policy evaluation deterministic.
20. Maintain backward compatibility with existing product APIs where
    possible.

------------------------------------------------------------------------

# 55. Suggested Implementation Phases

## Phase 1: Foundation

Implement:

``` text
Tenants
Users
External Identities
Groups
Profiles
Roles
Permissions
Role-Permission mappings
```

Seed the initial permission catalog.

## Phase 2: Authentication

Implement common authentication abstraction:

``` text
Local DB
AD/LDAP
OIDC
SAML
```

Implement:

``` text
Identity Mapping
JIT Provisioning
JWT Session
```

## Phase 3: RBAC Authorization

Implement:

``` text
User Context
Role Resolver
Permission Resolver
Authorization Middleware
```

Support:

``` text
ALLOW
DENY
```

## Phase 4: Scope

Implement:

``` text
Tenant Scope
Product Scope
Resource Scope
Object/Asset Scope
```

## Phase 5: ABAC

Implement:

``` text
Subject Attributes
Resource Attributes
Environment Attributes
Policy Conditions
Policy Evaluation
```

## Phase 6: MFA / Approval

Implement:

``` text
MFA
APPROVAL
```

as authorization outcomes.

## Phase 7: Audit

Implement:

``` text
Authorization Decision Events
Administrative Authorization Events
Audit Storage
```

## Phase 8: Product Integration

Integrate authorization middleware into:

``` text
tbSIEM
tbSOAR
tbPAM
tbNAC
tbVA
Patch
tbSyslog
tbIAM
```

Start with the highest-priority protected APIs.

------------------------------------------------------------------------

# 56. Cursor Execution Prompt

Use the following as the main instruction when giving this document to
Cursor:

``` text
You are implementing the CyberSIO Identity, RBAC and Authorization layer described in this specification.

IMPORTANT:
- Inspect the existing repository before making changes.
- Treat existing production code as valuable. Do not rewrite unrelated modules.
- Reuse existing database, authentication, logging, Redis, middleware and configuration infrastructure where possible.
- Preserve existing API contracts unless a change is explicitly required.
- Use PostgreSQL-compatible relational design.
- If the existing backend uses raw SQL, continue using raw SQL. Do not introduce an ORM just for this feature.
- Authentication and authorization must remain separate.
- Authorization must be centralized and reusable by all CyberSIO products.
- Permissions must be atomic Product + Resource + Action.
- Roles aggregate permissions.
- Scope is a separate authorization dimension.
- RBAC and ABAC must be evaluated together by the authorization/policy engine.
- Tenant isolation must always be enforced.
- Backend authorization is mandatory even if frontend permission checks exist.
- Authorization must fail closed.
- Never trust role, permission or tenant information supplied directly by the client.
- Do not hard-code roles such as SOC_ANALYST into product APIs.
- Do not hard-code product-specific permission logic into the authorization engine.
- Add migrations, indexes, foreign keys and constraints.
- Add unit, integration and security tests.
- Add audit logging for authorization decisions.
- Keep the implementation extensible for new products, resources, actions, roles and policies.

Before coding:
1. Inspect repository structure.
2. Identify current authentication flow.
3. Identify current user/tenant tables.
4. Identify database access layer.
5. Identify API Gateway/middleware.
6. Identify product API structure.
7. Identify Redis/caching infrastructure.
8. Identify current logging/audit mechanisms.
9. Produce a concise implementation plan based on the actual repository.
10. Identify conflicts between the existing implementation and this specification.

Then implement incrementally.

For every change:
- Explain what is being changed.
- Show affected files.
- Keep changes focused.
- Do not silently change unrelated functionality.
- Add tests for the behavior being implemented.

The target end-to-end flow is:

User
-> CyberSIO UI
-> API Gateway
-> Authentication
-> Identity Mapping
-> Tenant Context
-> Profile
-> Groups / Roles
-> Permissions
-> Resource / Scope
-> Policy Engine (RBAC + ABAC)
-> Authorization Decision
-> Product API
-> Resource
-> Audit Service

The final authorization outcomes are:

ALLOW
DENY
MFA
APPROVAL

Implement the system so that every protected product API can use a common authorization interface such as:

authorize({
  product,
  resource,
  action,
  resourceId,
  tenantId,
  subject,
  scope,
  environment
})

and receive a deterministic AuthorizationDecision.

Do not consider the implementation complete until:
- database migrations exist,
- seed permissions exist,
- authorization middleware exists,
- at least one product API is protected end-to-end,
- tenant isolation is tested,
- missing permission is tested,
- scope denial is tested,
- ABAC/policy evaluation is tested,
- MFA/approval outcomes are tested,
- audit events are generated,
- and the existing application still starts successfully.
```

------------------------------------------------------------------------

# 57. Definition of Done

The implementation is complete only when:

``` text
[ ] Local authentication works
[ ] AD/LDAP authentication works
[ ] OIDC authentication works
[ ] SAML authentication works

[ ] External identity mapping works
[ ] JIT provisioning works
[ ] Tenant context is resolved
[ ] User groups are resolved
[ ] User profile is resolved
[ ] Roles are resolved
[ ] Effective permissions are resolved

[ ] Product/Resource/Action permissions work
[ ] Canonical permission identifiers work
[ ] Resource scope works
[ ] Tenant scope works
[ ] Object/Asset scope works

[ ] Subject ABAC attributes work
[ ] Resource ABAC attributes work
[ ] Environment ABAC attributes work
[ ] Policy evaluation works
[ ] Policy precedence is deterministic

[ ] ALLOW works
[ ] DENY works
[ ] MFA works
[ ] APPROVAL works

[ ] API middleware enforcement works
[ ] Frontend cannot bypass backend authorization
[ ] Cross-tenant access is blocked
[ ] Horizontal privilege escalation is blocked
[ ] Vertical privilege escalation is blocked

[ ] Authorization audit records are generated
[ ] Secrets are not written to audit logs

[ ] Database migrations exist
[ ] Foreign keys exist
[ ] Unique constraints exist
[ ] Required indexes exist

[ ] Unit tests pass
[ ] Integration tests pass
[ ] Security tests pass
[ ] End-to-end authorization flow passes

[ ] Existing CyberSIO products continue working
[ ] New products can add permissions without redesigning the core model
```

------------------------------------------------------------------------

# 58. Final Architecture Summary

``` text
                         +----------------+
                         |      USER      |
                         +-------+--------+
                                 |
                                 v
                       +--------------------+
                       | CyberSIO Frontend  |
                       +---------+----------+
                                 |
                                 v
                       +--------------------+
                       |    API Gateway     |
                       | JWT / Tenant /     |
                       | Routing / Rate     |
                       +---------+----------+
                                 |
                                 v
       =====================================================
                       CYBERSIO IAM
       =====================================================

       +--------------------+
       | Authentication     |
       | Local / LDAP /     |
       | OIDC / SAML        |
       +---------+----------+
                 |
                 v
       +--------------------+
       | Identity Mapping   |
       | + JIT Provisioning |
       +---------+----------+
                 |
                 v
       +--------------------+
       | User / Tenant      |
       | Groups / Profile   |
       | Attributes         |
       +---------+----------+
                 |
                 v
       +--------------------+
       | RBAC               |
       | User -> Roles      |
       | Roles -> Perms     |
       +---------+----------+
                 |
                 v
       +--------------------+
       | Permission Match   |
       | Product.Resource   |
       | .Action            |
       +---------+----------+
                 |
                 v
       +--------------------+
       | Resource + Scope   |
       | Tenant/Product/    |
       | Object/Asset       |
       +---------+----------+
                 |
                 v
       +--------------------+
       | Policy Engine      |
       | RBAC + ABAC        |
       +---------+----------+
                 |
          +------+------+------+------+
          |      |      |      |
          v      v      v      v
        ALLOW   DENY   MFA  APPROVAL
          |
          v
       +--------------------+
       |    Product API     |
       +---------+----------+
                 |
                 v
       +--------------------+
       | Protected Resource |
       +---------+----------+
                 |
                 v
       +--------------------+
       |   Audit Service    |
       +--------------------+
```

## Core Rule

``` text
AUTHENTICATION answers:
    "Who are you?"

AUTHORIZATION answers:
    "What are you allowed to do,
     on which resource,
     within which scope,
     under which conditions?"

RBAC answers:
    "What entitlements does this identity have?"

ABAC answers:
    "Do contextual conditions permit this operation?"

SCOPE answers:
    "Where is that permission valid?"

POLICY ENGINE answers:
    "What is the final decision?"

AUDIT answers:
    "What happened, who did it, where, and what was decided?"
```
