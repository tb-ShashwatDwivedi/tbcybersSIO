# Figma → Backend API Mapping

| Figma Screen | Resource | API Endpoints | Permission (cybersio) | Tables | Audit Event |
|---|---|---|---|---|---|
| Users | user | GET/POST/PATCH/DELETE `/api/users` | user.read/create/update/delete | users, user_credentials, user_roles | USER_* |
| Groups | group | GET/POST/PATCH/DELETE `/api/groups` | group.* | groups, user_groups, group_roles | — |
| Profiles | profile | GET/POST/PATCH/DELETE `/api/profiles` | profile.* | profiles, user_profiles, profile_roles | — |
| Roles | role | GET/POST/PATCH/DELETE `/api/roles` | role.* | roles, role_permissions, user_roles | ROLE_* |
| Permissions | permission | GET `/api/permissions` | permission.read | permissions, products, resources, actions | — |
| Scopes | scope | GET/POST/PATCH/DELETE `/api/scopes` | scope.* | authorization_scopes, role_scopes | SCOPE_* |
| Policies | policy | GET/POST/PATCH/DELETE `/api/policies` | policy.* | policies | POLICY_* |
| Access Evaluation | authorization | POST `/api/authorization/evaluate` | authorization.read | audit_logs | AUTHORIZATION_* |
| Authorization Logs / Audit | audit_log | GET `/api/audit-logs` | audit_log.read | audit_logs | — |
| Login (implicit) | auth | POST `/api/auth/login`, `/refresh`, `/logout`, GET `/me` | — | user_sessions, refresh_tokens | AUTHENTICATION_* |
| Tenants (platform) | tenant | GET/POST/PATCH/DELETE `/api/tenants` | tenant.* | tenants, roles, users | TENANT_* |
