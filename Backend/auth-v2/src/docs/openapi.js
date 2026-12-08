import { AUDIT_EXPORT_COLUMN_KEYS } from '../lib/audit-export.js';

const API_PREFIX = '/v2/api';

const bearerSecurity = [{ bearerAuth: [] }];
/** Either a user access token or the catalog service key. */
const catalogCreateSecurity = [{ bearerAuth: [] }, { catalogServiceKey: [] }];
const catalogServiceKeyHeader = {
  name: 'x-auth-v2-service-key',
  in: 'header',
  required: false,
  schema: { type: 'string' },
  description:
    'PERMISSION_CATALOG_SERVICE_API_KEY. A valid value skips the access token. Alias header: x-api-key.',
};

const paginationQuery = [
  {
    name: 'page',
    in: 'query',
    schema: { type: 'integer', minimum: 0, default: 0 },
    description: 'Zero-based page index. Server computes offset as page * limit.',
  },
  { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 15 } },
  { name: 'sortBy', in: 'query', schema: { type: 'string', default: 'created_at' } },
  {
    name: 'sortOrder',
    in: 'query',
    schema: { type: 'string', enum: ['asc', 'desc'], default: 'desc' },
  },
];

const tenantScopeQuery = {
  name: 'tenantId',
  in: 'query',
  schema: { type: 'string', format: 'uuid' },
  description:
    'Target tenant. Platform admin (`cybersio.tenant.read`) may set this to list or manage users in a customer tenant.',
};

/** Shared list filter (roles, profiles, permissions): resolved server-side via resolveListProductFilter. */
const productIdListQuery = {
  name: 'productId',
  in: 'query',
  schema: { type: 'string' },
  description:
    'Product filter by catalog UUID (`GET /v2/api/permissions/meta/products`). ' +
    'Use `null` or `platform` for rows with no product. Alias query param: `product_id`. ' +
    'When set, takes precedence over `product` and `productName`.',
};

const productCodeListQuery = {
  name: 'product',
  in: 'query',
  schema: { type: 'string', example: 'tbpam' },
  description:
    'Product filter by code (case-insensitive) when `productId` is omitted, e.g. `cybersio`, `tbpam`. ' +
    'Aliases: `productCode`, `product_code`. Values `null` / `platform` mean no product.',
};

const productNameListQuery = {
  name: 'productName',
  in: 'query',
  schema: { type: 'string', example: 'tbPAM' },
  description:
    'Product filter by display name (case-insensitive exact match) when `productId` and product code are omitted. ' +
    'Alias: `product_name`. Value `platform` means no product.',
};

const productListQueries = [productIdListQuery, productCodeListQuery, productNameListQuery];

const idParam = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string', format: 'uuid' },
};

function successResponse(schemaRef, description = 'Success') {
  return {
    description,
    content: {
      'application/json': {
        schema: {
          type: 'object',
          required: ['success', 'data'],
          properties: {
            success: { type: 'boolean', example: true },
            data: { $ref: schemaRef },
          },
        },
      },
    },
  };
}

function createdResponse(schemaRef) {
  return successResponse(schemaRef, 'Created');
}

function errorResponse(status, description) {
  return {
    description,
    content: {
      'application/json': {
        schema: { $ref: '#/components/schemas/ErrorResponse' },
      },
    },
  };
}

function jsonBody(schemaRef, required = true) {
  return {
    required,
    content: {
      'application/json': {
        schema: { $ref: schemaRef },
      },
    },
  };
}

function crudPaths({
  tag,
  basePath,
  resourceSchema,
  listSchema,
  createBodySchema,
  updateBodySchema,
  tenantScoped = false,
  listExtraParameters = [],
}) {
  const scopedQuery = tenantScoped ? [tenantScopeQuery] : [];
  const itemScopedQuery = tenantScoped ? [tenantScopeQuery, idParam] : [idParam];

  return {
    [`${basePath}`]: {
      get: {
        tags: [tag],
        summary: `List ${tag}`,
        description:
          listExtraParameters.length > 0
            ? 'Optional product filter: `productId` / `product` / `productName` (same resolution as GET `/permissions`).'
            : undefined,
        security: bearerSecurity,
        parameters: [
          ...paginationQuery,
          ...scopedQuery,
          ...listExtraParameters,
          {
            name: 'search',
            in: 'query',
            schema: { type: 'string' },
          },
          {
            name: 'status',
            in: 'query',
            schema: { type: 'string', enum: ['active', 'inactive', 'suspended'] },
          },
        ],
        responses: {
          200: successResponse(listSchema),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
      post: {
        tags: [tag],
        summary: `Create ${tag}`,
        security: bearerSecurity,
        requestBody: jsonBody(createBodySchema),
        responses: {
          201: createdResponse(resourceSchema),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          409: errorResponse(409, 'Conflict'),
        },
      },
    },
    [`${basePath}/{id}`]: {
      get: {
        tags: [tag],
        summary: `Get ${tag} by ID`,
        security: bearerSecurity,
        parameters: itemScopedQuery,
        responses: {
          200: successResponse(resourceSchema),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          404: errorResponse(404, 'Not found'),
        },
      },
      patch: {
        tags: [tag],
        summary: `Update ${tag}`,
        security: bearerSecurity,
        parameters: itemScopedQuery,
        requestBody: jsonBody(updateBodySchema),
        responses: {
          200: successResponse(resourceSchema),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          404: errorResponse(404, 'Not found'),
        },
      },
      delete: {
        tags: [tag],
        summary: `Delete ${tag}`,
        security: bearerSecurity,
        parameters: itemScopedQuery,
        responses: {
          200: successResponse('#/components/schemas/DeletedResponse'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          404: errorResponse(404, 'Not found'),
        },
      },
    },
  };
}

export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'CyberSIO API',
    version: '1.0.0',
    description:
      'Identity and access management API for CyberSIO. All successful responses use `{ success: true, data }`. Errors use `{ success: false, message, code }`. ' +
      'Deploy behind dist-api-gateway (or another trusted reverse proxy) so client IP audit/session fields honor `X-Forwarded-For` / `X-Real-IP`; set `TRUST_PROXY` to the trusted hop count (default `1`). ' +
      'Holders of `tbpam.administer.administer` may call Users, Roles, Profiles, and Permissions routes without product-specific IAM keys (same gate as SUPER_ADMIN for those resources only).',
  },
  servers: [{ url: '/', description: 'Current host' }],
  tags: [
    { name: 'Health' },
    { name: 'Auth' },
    { name: 'Users' },
    { name: 'Tenants' },
    { name: 'Roles' },
    { name: 'Permissions' },
    { name: 'Groups' },
    { name: 'Profiles' },
    { name: 'Scopes' },
    { name: 'Policies' },
    { name: 'Authorization' },
    { name: 'Audit' },
    {
      name: 'License',
      description:
        'Platform and product licenses. GET routes: TENANT_ADMIN or SUPER_ADMIN in the session tenant (direct role, profile, or group). POST/PATCH: SUPER_ADMIN only. Optional tenantId query (SUPER_ADMIN with cybersio.tenant.read) targets another tenant.',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: `Access token from \`${API_PREFIX}/auth/login\` or \`${API_PREFIX}/auth/refresh\``,
      },
      catalogServiceKey: {
        type: 'apiKey',
        in: 'header',
        name: 'x-auth-v2-service-key',
        description:
          'Shared secret `PERMISSION_CATALOG_SERVICE_API_KEY`. On permission catalog and POST `/roles/by-permission-keys` this replaces the access token. Alias header: `x-api-key`.',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        required: ['success', 'message', 'code'],
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string', example: 'Validation failed' },
          code: {
            type: 'string',
            enum: [
              'INTERNAL_ERROR',
              'NOT_FOUND',
              'UNAUTHORIZED',
              'FORBIDDEN',
              'VALIDATION_ERROR',
              'CONFLICT',
            ],
          },
        },
      },
      DeletedResponse: {
        type: 'object',
        properties: {
          deleted: { type: 'boolean', example: true },
        },
      },
      PaginatedMeta: {
        type: 'object',
        required: ['items', 'hasMore'],
        properties: {
          items: { type: 'array', items: {} },
          hasMore: { type: 'boolean' },
        },
      },
      HealthStatus: {
        type: 'object',
        properties: {
          status: { type: 'string', example: 'ok' },
        },
      },
      LoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email', example: 'admin@acme.example' },
          password: { type: 'string', format: 'password', example: 'secret' },
        },
        description:
          'Tenant is resolved from the user email (globally unique per active user). Username and tenantSlug are not accepted on login.',
      },
      OtpRequest: {
        type: 'object',
        required: ['email'],
        properties: {
          email: { type: 'string', format: 'email', example: 'admin@acme.example' },
        },
      },
      OtpRequestResponse: {
        type: 'object',
        properties: {
          message: { type: 'string' },
          challengeId: { type: 'string', format: 'uuid' },
          expiresIn: { type: 'integer', description: 'OTP TTL in seconds' },
        },
      },
      OtpVerifyRequest: {
        type: 'object',
        required: ['email', 'otp', 'challengeId'],
        properties: {
          email: { type: 'string', format: 'email' },
          otp: { type: 'string', example: '123456' },
          challengeId: { type: 'string', format: 'uuid' },
        },
      },
      PasswordResetRequest: {
        type: 'object',
        required: ['email'],
        properties: {
          email: { type: 'string', format: 'email' },
        },
      },
      PasswordResetRequestResponse: {
        type: 'object',
        properties: {
          message: { type: 'string' },
        },
      },
      PasswordResetConfirmRequest: {
        type: 'object',
        required: ['token', 'newPassword'],
        properties: {
          token: { type: 'string' },
          newPassword: { type: 'string', format: 'password' },
        },
      },
      PasswordResetConfirmResponse: {
        type: 'object',
        properties: {
          message: { type: 'string' },
        },
      },
      PasswordPolicySettings: {
        type: 'object',
        properties: {
          complexity: {
            type: 'object',
            properties: {
              enabled: { type: 'boolean' },
              min_length: { type: 'integer', minimum: 8, maximum: 128 },
              require_uppercase: { type: 'boolean' },
              require_lowercase: { type: 'boolean' },
              require_digit: { type: 'boolean' },
              require_special: { type: 'boolean' },
              disallow_username_email: { type: 'boolean' },
              history_count: { type: 'integer', minimum: 0, maximum: 24 },
            },
          },
          rotation: {
            type: 'object',
            properties: {
              enabled: { type: 'boolean' },
              max_age_days: { type: 'integer', minimum: 1, maximum: 3650 },
              warn_before_days: { type: 'integer', minimum: 0, maximum: 90 },
            },
          },
        },
      },
      PasswordPolicyResponse: {
        type: 'object',
        properties: {
          effective: { $ref: '#/components/schemas/PasswordPolicySettings' },
          defaults: { $ref: '#/components/schemas/PasswordPolicySettings' },
          stored: { $ref: '#/components/schemas/PasswordPolicySettings' },
        },
      },
      LdapLoginRequest: {
        type: 'object',
        required: ['username', 'password'],
        properties: {
          username: {
            type: 'string',
            example: 'jdoe',
            description: 'sAMAccountName, or user@loginDomain',
          },
          password: { type: 'string', format: 'password', example: 'UserPassword123!' },
          loginDomain: {
            type: 'string',
            example: 'tech-bridge.biz',
            description: 'Required unless username includes @domain or providerId is set',
          },
          providerId: {
            type: 'string',
            example: 'tech-bridge',
            description: 'Provider configKey or DB uuid; optional if loginDomain uniquely resolves',
          },
        },
        example: {
          username: 'jdoe',
          password: 'UserPassword123!',
          loginDomain: 'tech-bridge.biz',
        },
      },
      LdapProvider: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid', example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' },
          configKey: { type: 'string', example: 'tech-bridge' },
          name: { type: 'string', example: 'Tech Bridge AD' },
          tenantId: { type: 'string', format: 'uuid', example: '11111111-2222-3333-4444-555555555555' },
          enabled: { type: 'boolean', example: true },
          url: { type: 'string', example: 'ldap://192.168.0.146:389' },
          bindDN: {
            type: 'string',
            example: 'CN=reader,CN=Users,DC=tech-bridge,DC=biz',
          },
          hasBindPassword: { type: 'boolean', example: true },
          searchBase: { type: 'string', example: 'DC=tech-bridge,DC=biz' },
          userFilter: {
            type: 'string',
            example: '(&(objectClass=user)(sAMAccountName={{username}}))',
          },
          authMode: { type: 'string', enum: ['direct'], example: 'direct' },
          loginDomains: {
            type: 'array',
            items: { type: 'string' },
            example: ['tech-bridge.biz'],
          },
          userDomain: { type: 'string', nullable: true, example: null },
          emailDomain: { type: 'string', nullable: true, example: 'tech-bridge.biz' },
          tls: { type: 'string', enum: ['none', 'ldaps', 'starttls'], example: 'none' },
          caFile: { type: 'string', nullable: true, example: null },
          connectTimeoutMs: { type: 'integer', example: 10000 },
          defaultRoleName: { type: 'string', nullable: true, example: 'TENANT_ADMIN' },
          syncFilter: {
            type: 'string',
            nullable: true,
            description: 'Optional LDAP filter for directory sync (defaults to enabled AD users)',
          },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time', nullable: true },
        },
      },
      LdapProviderList: {
        type: 'object',
        properties: {
          items: { type: 'array', items: { $ref: '#/components/schemas/LdapProvider' } },
          ldapConfigured: { type: 'boolean', example: true },
        },
        example: {
          items: [
            {
              id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
              configKey: 'tech-bridge',
              name: 'Tech Bridge AD',
              tenantId: '11111111-2222-3333-4444-555555555555',
              enabled: true,
              url: 'ldap://192.168.0.146:389',
              bindDN: 'CN=reader,CN=Users,DC=tech-bridge,DC=biz',
              hasBindPassword: true,
              searchBase: 'DC=tech-bridge,DC=biz',
              userFilter: '(&(objectClass=user)(sAMAccountName={{username}}))',
              authMode: 'direct',
              loginDomains: ['tech-bridge.biz'],
              emailDomain: 'tech-bridge.biz',
              tls: 'none',
              connectTimeoutMs: 10000,
              defaultRoleName: 'TENANT_ADMIN',
            },
          ],
          ldapConfigured: true,
        },
      },
      CreateLdapProviderRequest: {
        type: 'object',
        required: [
          'configKey',
          'name',
          'url',
          'bindDN',
          'bindPassword',
          'searchBase',
          'userFilter',
          'authMode',
          'loginDomains',
        ],
        properties: {
          configKey: {
            type: 'string',
            example: 'tech-bridge',
            description: 'Stable key (1–100 chars: alphanumeric, _, -). Unique globally.',
          },
          name: { type: 'string', example: 'Tech Bridge AD' },
          url: { type: 'string', example: 'ldap://192.168.0.146:389' },
          bindDN: {
            type: 'string',
            example: 'CN=reader,CN=Users,DC=tech-bridge,DC=biz',
          },
          bindPassword: {
            type: 'string',
            format: 'password',
            example: 'BindAccountSecret!',
            description: 'Stored encrypted; never returned by GET/list.',
          },
          searchBase: { type: 'string', example: 'DC=tech-bridge,DC=biz' },
          userFilter: {
            type: 'string',
            example: '(&(objectClass=user)(sAMAccountName={{username}}))',
            description: 'Must include {{username}} placeholder',
          },
          authMode: { type: 'string', enum: ['direct'], example: 'direct' },
          loginDomains: {
            type: 'array',
            items: { type: 'string' },
            example: ['tech-bridge.biz'],
            description: 'Domains used to resolve provider on login (globally unique)',
          },
          emailDomain: { type: 'string', example: 'tech-bridge.biz' },
          userDomain: { type: 'string', example: 'tech-bridge.biz' },
          tls: { type: 'string', enum: ['none', 'ldaps', 'starttls'], example: 'none' },
          caFile: { type: 'string', nullable: true, example: null },
          connectTimeoutMs: { type: 'integer', example: 10000, minimum: 1000 },
          defaultRoleName: { type: 'string', example: 'TENANT_ADMIN' },
          syncFilter: {
            type: 'string',
            example: '(&(objectClass=user)(!(userAccountControl:1.2.840.113556.1.4.803:=2)))',
            description: 'Optional; directory sync search filter',
          },
          isEnabled: { type: 'boolean', example: true },
        },
        example: {
          configKey: 'tech-bridge',
          name: 'Tech Bridge AD',
          url: 'ldap://192.168.0.146:389',
          bindDN: 'CN=reader,CN=Users,DC=tech-bridge,DC=biz',
          bindPassword: 'BindAccountSecret!',
          searchBase: 'DC=tech-bridge,DC=biz',
          userFilter: '(&(objectClass=user)(sAMAccountName={{username}}))',
          authMode: 'direct',
          loginDomains: ['tech-bridge.biz'],
          emailDomain: 'tech-bridge.biz',
          tls: 'none',
          connectTimeoutMs: 10000,
          defaultRoleName: 'TENANT_ADMIN',
          isEnabled: true,
        },
      },
      UpdateLdapProviderRequest: {
        type: 'object',
        description: 'Partial update. Omit bindPassword to keep the existing encrypted secret.',
        properties: {
          name: { type: 'string', example: 'Tech Bridge AD' },
          url: { type: 'string', example: 'ldaps://ad.tech-bridge.biz:636' },
          bindDN: {
            type: 'string',
            example: 'CN=reader,CN=Users,DC=tech-bridge,DC=biz',
          },
          bindPassword: {
            type: 'string',
            format: 'password',
            example: 'NewBindSecret!',
            description: 'Optional; omit to keep existing password',
          },
          searchBase: { type: 'string', example: 'DC=tech-bridge,DC=biz' },
          userFilter: {
            type: 'string',
            example: '(&(objectClass=user)(sAMAccountName={{username}}))',
          },
          authMode: { type: 'string', enum: ['direct'], example: 'direct' },
          loginDomains: {
            type: 'array',
            items: { type: 'string' },
            example: ['tech-bridge.biz'],
          },
          emailDomain: { type: 'string', example: 'tech-bridge.biz' },
          userDomain: { type: 'string', example: 'tech-bridge.biz' },
          tls: { type: 'string', enum: ['none', 'ldaps', 'starttls'], example: 'ldaps' },
          caFile: { type: 'string', nullable: true },
          connectTimeoutMs: { type: 'integer', example: 15000, minimum: 1000 },
          defaultRoleName: { type: 'string', example: 'TENANT_ADMIN' },
          isEnabled: { type: 'boolean', example: true },
        },
        example: {
          name: 'Tech Bridge AD',
          url: 'ldaps://ad.tech-bridge.biz:636',
          tls: 'ldaps',
          connectTimeoutMs: 15000,
          isEnabled: true,
        },
      },
      RefreshRequest: {
        type: 'object',
        required: ['refreshToken'],
        properties: {
          refreshToken: { type: 'string', example: 'opaque-refresh-token' },
        },
      },
      TokenResponse: {
        type: 'object',
        properties: {
          accessToken: { type: 'string' },
          refreshToken: { type: 'string' },
          expiresIn: { type: 'integer', description: 'Access token TTL in seconds' },
          sessionId: { type: 'string', format: 'uuid' },
        },
      },
      LogoutResponse: {
        type: 'object',
        properties: {
          message: { type: 'string', example: 'Logged out' },
        },
      },
      RoleRef: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          description: { type: 'string', nullable: true },
        },
      },
      GroupRef: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          description: { type: 'string', nullable: true },
        },
      },
      ProfileRef: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          description: { type: 'string', nullable: true },
          product_id: { type: 'string', format: 'uuid', nullable: true },
          product_code: { type: 'string', nullable: true },
        },
      },
      PermissionRef: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          permission_key: { type: 'string', example: 'iam.user.read' },
          description: { type: 'string', nullable: true },
          product_code: { type: 'string' },
          resource_code: { type: 'string' },
          action_code: { type: 'string' },
        },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          tenant_id: { type: 'string', format: 'uuid' },
          username: { type: 'string' },
          email: { type: 'string', format: 'email' },
          display_name: { type: 'string', nullable: true },
          organization: {
            type: 'string',
            nullable: true,
            description: 'From AD company attribute when synced via LDAP',
            example: 'Tech Bridge',
          },
          status: { type: 'string', enum: ['active', 'inactive', 'suspended'] },
          identity_source: { type: 'string', example: 'local' },
          last_login_at: { type: 'string', format: 'date-time', nullable: true },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time', nullable: true },
        },
      },
      UserDetail: {
        allOf: [
          { $ref: '#/components/schemas/User' },
          {
            type: 'object',
            properties: {
              roles: { type: 'array', items: { $ref: '#/components/schemas/RoleRef' } },
              groups: { type: 'array', items: { $ref: '#/components/schemas/GroupRef' } },
              profiles: { type: 'array', items: { $ref: '#/components/schemas/ProfileRef' } },
              roleIds: {
                type: 'array',
                items: { type: 'string', format: 'uuid' },
                description: 'Direct role assignment ids (same order as roles).',
              },
              profileIds: {
                type: 'array',
                items: { type: 'string', format: 'uuid' },
                description: 'Assigned profile ids (same order as profiles).',
              },
            },
          },
        ],
      },
      UserListItem: {
        allOf: [
          { $ref: '#/components/schemas/User' },
          {
            type: 'object',
            properties: {
              profiles: { type: 'array', items: { $ref: '#/components/schemas/ProfileRef' } },
              profileIds: {
                type: 'array',
                items: { type: 'string', format: 'uuid' },
                description: 'Assigned profile ids (same order as profiles).',
              },
            },
          },
        ],
      },
      UserList: {
        allOf: [
          { $ref: '#/components/schemas/PaginatedMeta' },
          {
            type: 'object',
            properties: {
              items: { type: 'array', items: { $ref: '#/components/schemas/UserListItem' } },
            },
          },
        ],
      },
      CreateUserRequest: {
        type: 'object',
        required: ['username', 'email', 'password'],
        properties: {
          tenantId: {
            type: 'string',
            format: 'uuid',
            description:
              'Target tenant when caller is platform admin. Same as `tenantId` query param.',
          },
          username: { type: 'string' },
          email: { type: 'string', format: 'email' },
          password: { type: 'string', format: 'password' },
          displayName: { type: 'string' },
          status: { type: 'string', enum: ['active', 'inactive', 'suspended'] },
          identitySource: { type: 'string', default: 'local' },
          roleIds: {
            type: 'array',
            items: { type: 'string', format: 'uuid' },
            description:
              'Optional direct role assignments. Prefer profileIds for product access; omit or send [] for none.',
          },
          profileIds: {
            type: 'array',
            items: { type: 'string', format: 'uuid' },
            description: 'Optional product profiles assigned to the user.',
          },
        },
      },
      UpdateUserRequest: {
        type: 'object',
        properties: {
          username: { type: 'string' },
          email: { type: 'string', format: 'email' },
          displayName: { type: 'string' },
          status: { type: 'string', enum: ['active', 'inactive', 'suspended'] },
          password: { type: 'string', format: 'password' },
          roleIds: {
            type: 'array',
            items: { type: 'string', format: 'uuid' },
            description:
              'Replaces all direct role assignments for this user in the tenant. Send multiple UUIDs to assign more than one role. Send [] to remove all direct roles.',
          },
          profileIds: {
            type: 'array',
            items: { type: 'string', format: 'uuid' },
            description: 'Replaces all profile assignments for this user in the tenant.',
          },
        },
      },
      TenantSessionPolicy: {
        type: 'object',
        description:
          'Session limits for this tenant. Omitted keys use env defaults (`SESSION_IDLE_TIMEOUT_SECONDS`, `MAX_CONCURRENT_SESSIONS`).',
        properties: {
          idle_timeout_seconds: {
            type: 'integer',
            minimum: 1,
            maximum: 2592000,
            example: 1800,
            description:
              'Idle logout after this many seconds without API calls (sliding window on `user_sessions.last_activity_at`). API returns 401 `SESSION_IDLE`.',
          },
          max_concurrent_sessions: {
            type: 'integer',
            minimum: 1,
            maximum: 100,
            example: 5,
            description: 'Max simultaneous active logins per user; oldest session revoked when limit exceeded on new login.',
          },
        },
      },
      TenantSettings: {
        type: 'object',
        additionalProperties: true,
        description: 'Tenant JSON config. Use `session` for idle timeout and concurrent login limits.',
        properties: {
          session: { $ref: '#/components/schemas/TenantSessionPolicy' },
        },
        example: {
          session: {
            idle_timeout_seconds: 1800,
            max_concurrent_sessions: 5,
          },
        },
      },
      Tenant: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string', example: 'Acme Corporation' },
          slug: { type: 'string', example: 'acme-corp' },
          status: { type: 'string', enum: ['active', 'inactive', 'suspended'] },
          settings: {
            allOf: [{ $ref: '#/components/schemas/TenantSettings' }],
            nullable: true,
          },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time', nullable: true },
        },
      },
      TenantCreated: {
        allOf: [
          { $ref: '#/components/schemas/Tenant' },
          {
            type: 'object',
            properties: {
              adminUser: {
                type: 'object',
                nullable: true,
                properties: {
                  id: { type: 'string', format: 'uuid' },
                  username: { type: 'string' },
                  email: { type: 'string', format: 'email' },
                },
              },
            },
          },
        ],
      },
      TenantList: {
        allOf: [
          { $ref: '#/components/schemas/PaginatedMeta' },
          {
            type: 'object',
            properties: {
              items: { type: 'array', items: { $ref: '#/components/schemas/Tenant' } },
            },
          },
        ],
      },
      CreateTenantRequest: {
        type: 'object',
        required: ['name', 'slug'],
        properties: {
          name: { type: 'string', example: 'Acme Corporation' },
          slug: { type: 'string', example: 'acme-corp', description: 'Lowercase URL-safe identifier' },
          status: { type: 'string', enum: ['active', 'inactive', 'suspended'], default: 'active' },
          settings: { $ref: '#/components/schemas/TenantSettings' },
          adminUsername: { type: 'string', description: 'Optional initial tenant admin username' },
          adminEmail: { type: 'string', format: 'email' },
          adminPassword: { type: 'string', format: 'password' },
          adminDisplayName: { type: 'string' },
        },
      },
      UpdateTenantRequest: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          slug: { type: 'string' },
          status: { type: 'string', enum: ['active', 'inactive', 'suspended'] },
          settings: {
            $ref: '#/components/schemas/TenantSettings',
            description:
              'Replaces the whole `settings` column (not a deep merge). To change session policy only, send existing keys plus `session`.',
          },
        },
        example: {
          settings: {
            session: {
              idle_timeout_seconds: 3600,
              max_concurrent_sessions: 3,
            },
          },
        },
      },
      Role: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          tenant_id: { type: 'string', format: 'uuid' },
          tenant_name: { type: 'string', nullable: true },
          product_id: { type: 'string', format: 'uuid', nullable: true },
          product_code: { type: 'string', nullable: true },
          product_name: { type: 'string', nullable: true },
          name: { type: 'string', description: 'Role name' },
          description: { type: 'string', nullable: true },
          status: { type: 'string', enum: ['active', 'inactive'] },
          is_system: { type: 'boolean' },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time', nullable: true },
        },
      },
      RoleDetail: {
        allOf: [
          { $ref: '#/components/schemas/Role' },
          {
            type: 'object',
            properties: {
              permissions: { type: 'array', items: { $ref: '#/components/schemas/PermissionRef' } },
            },
          },
        ],
      },
      RoleList: {
        allOf: [
          { $ref: '#/components/schemas/PaginatedMeta' },
          {
            type: 'object',
            properties: {
              items: { type: 'array', items: { $ref: '#/components/schemas/Role' } },
            },
          },
        ],
      },
      CreateRoleRequest: {
        type: 'object',
        required: ['name', 'productId'],
        properties: {
          productId: { type: 'string', format: 'uuid' },
          name: { type: 'string', example: 'Security Analyst' },
          description: { type: 'string', example: 'Read-only SOC access' },
          status: { type: 'string', enum: ['active', 'inactive'] },
          permissionIds: { type: 'array', items: { type: 'string', format: 'uuid' } },
        },
      },
      CreateRoleByPermissionKeysRequest: {
        type: 'object',
        required: ['name', 'productName', 'permissionKeys'],
        properties: {
          productName: {
            type: 'string',
            example: 'tbPAM',
            description: 'Catalog product display name (case-insensitive exact match). Required.',
          },
          name: { type: 'string', example: 'PAM Operator' },
          description: { type: 'string', example: 'Provisioned via automation' },
          status: { type: 'string', enum: ['active', 'inactive'] },
          permissionKeys: {
            type: 'array',
            minItems: 1,
            items: { type: 'string', example: 'tbpam.administer.administer' },
            description: 'Catalog permission_key values; all must exist, be enabled, and belong to productName.',
          },
        },
      },
      CreateRoleByPermissionKeysResult: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          productId: { type: 'string', format: 'uuid' },
          productName: { type: 'string' },
          permissionKeys: { type: 'array', items: { type: 'string' } },
          tenantCount: { type: 'integer' },
          created: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                tenantId: { type: 'string', format: 'uuid' },
                roleId: { type: 'string', format: 'uuid' },
              },
            },
          },
          skipped: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                tenantId: { type: 'string', format: 'uuid' },
                roleId: { type: 'string', format: 'uuid', nullable: true },
                reason: { type: 'string' },
              },
            },
          },
        },
      },
      UpdateRoleRequest: {
        type: 'object',
        properties: {
          productId: { type: 'string', format: 'uuid' },
          name: { type: 'string', example: 'Security Analyst' },
          description: { type: 'string', example: 'Read-only SOC access' },
          status: { type: 'string', enum: ['active', 'inactive'] },
          permissionIds: { type: 'array', items: { type: 'string', format: 'uuid' } },
        },
        description:
          'System roles (e.g. TENANT_ADMIN): `permissionIds` and `description` may change; `name` and `status` are fixed.',
      },
      Permission: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          permission_key: { type: 'string' },
          description: { type: 'string', nullable: true },
          is_enabled: { type: 'boolean' },
          product_code: { type: 'string' },
          product_name: { type: 'string' },
          resource_code: { type: 'string' },
          resource_name: { type: 'string' },
          action_code: { type: 'string' },
        },
      },
      PermissionList: {
        allOf: [
          { $ref: '#/components/schemas/PaginatedMeta' },
          {
            type: 'object',
            properties: {
              items: { type: 'array', items: { $ref: '#/components/schemas/Permission' } },
            },
          },
        ],
      },
      CreatePermissionRequest: {
        type: 'object',
        required: ['productCode', 'resourceCode', 'actionCode'],
        properties: {
          productCode: {
            type: 'string',
            example: 'cybersio',
            description:
              'Product code (`cybersio` from IAM console; `tbsiem`, `tbsoar`, etc. from tool admin). Requires matching `{product}.permission.create`.',
          },
          resourceCode: { type: 'string', example: 'custom_report' },
          resource: { type: 'string', description: 'Alias for resourceCode' },
          resourceName: { type: 'string', description: 'Display name; defaults to resourceCode' },
          actionCode: { type: 'string', example: 'read' },
          description: { type: 'string' },
        },
      },
      CreatePermissionsBulkRequest: {
        type: 'object',
        required: ['permissions'],
        properties: {
          permissions: {
            type: 'array',
            maxItems: 100,
            items: { $ref: '#/components/schemas/CreatePermissionRequest' },
          },
        },
      },
      CreatePermissionsBulkResponse: {
        type: 'object',
        properties: {
          created: { type: 'array', items: { $ref: '#/components/schemas/Permission' } },
          errors: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                index: { type: 'integer' },
                message: { type: 'string' },
                code: { type: 'string' },
              },
            },
          },
          createdCount: { type: 'integer' },
          errorCount: { type: 'integer' },
        },
      },
      PermissionCatalogSeedResult: {
        type: 'object',
        properties: {
          permissionsProcessed: { type: 'integer' },
          catalogCountsByProduct: {
            type: 'object',
            additionalProperties: { type: 'integer' },
            description: 'Rows in permissions table per catalog product code after upsert (from DB).',
          },
          alreadySeeded: {
            type: 'boolean',
            description:
              'When true, every body permission_key already exists (enabled) with no extra tbsoar.* rows — purge and body upsert were skipped.',
          },
          message: { type: 'string' },
          permissionsFromBodyUpserted: {
            type: 'integer',
            description: 'Rows upserted from request body `permissions` (e.g. tbSOAR permissions.json).',
          },
          permissionsFromBodyErrorCount: { type: 'integer' },
          permissionsFromBodyErrors: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                index: { type: 'integer' },
                message: { type: 'string' },
                code: { type: 'string' },
              },
            },
          },
          tbsoarPurged: {
            type: 'integer',
            description: 'tbsoar.* rows removed when purgeTbsoar was true (before seed).',
          },
          purgeTbsoar: { type: 'boolean' },
          purgeLegacyTbiam: { type: 'boolean' },
          syncRoles: { type: 'boolean' },
        },
      },
      UpdatePermissionRequest: {
        type: 'object',
        properties: {
          description: { type: 'string' },
          isEnabled: { type: 'boolean' },
        },
        description: 'Catalog key (product.resource.action) is immutable after create.',
      },
      PermissionMetaProducts: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', format: 'uuid' },
                code: { type: 'string', example: 'tbsiem' },
                name: { type: 'string', example: 'tbSIEM' },
              },
            },
          },
        },
      },
      PermissionMetaActions: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                code: { type: 'string', example: 'read' },
                description: { type: 'string', nullable: true },
              },
            },
          },
        },
      },
      Group: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          tenant_id: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          description: { type: 'string', nullable: true },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time', nullable: true },
        },
      },
      GroupDetail: {
        allOf: [
          { $ref: '#/components/schemas/Group' },
          {
            type: 'object',
            properties: {
              members: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string', format: 'uuid' },
                    username: { type: 'string' },
                    email: { type: 'string' },
                  },
                },
              },
            },
          },
        ],
      },
      GroupList: {
        allOf: [
          { $ref: '#/components/schemas/PaginatedMeta' },
          {
            type: 'object',
            properties: {
              items: { type: 'array', items: { $ref: '#/components/schemas/Group' } },
            },
          },
        ],
      },
      CreateGroupRequest: {
        type: 'object',
        required: ['name'],
        properties: {
          name: { type: 'string' },
          description: { type: 'string' },
          memberIds: { type: 'array', items: { type: 'string', format: 'uuid' } },
          roleIds: { type: 'array', items: { type: 'string', format: 'uuid' } },
        },
      },
      UpdateGroupRequest: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          description: { type: 'string' },
          memberIds: { type: 'array', items: { type: 'string', format: 'uuid' } },
          roleIds: { type: 'array', items: { type: 'string', format: 'uuid' } },
        },
      },
      Profile: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          tenant_id: { type: 'string', format: 'uuid' },
          product_id: { type: 'string', format: 'uuid', nullable: true },
          product_code: { type: 'string', nullable: true },
          name: { type: 'string' },
          description: { type: 'string', nullable: true },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time', nullable: true },
        },
      },
      ProfileList: {
        allOf: [
          { $ref: '#/components/schemas/PaginatedMeta' },
          {
            type: 'object',
            properties: {
              items: { type: 'array', items: { $ref: '#/components/schemas/Profile' } },
            },
          },
        ],
      },
      CreateProfileRequest: {
        type: 'object',
        required: ['name', 'productId'],
        properties: {
          productId: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          description: { type: 'string' },
          roleIds: { type: 'array', items: { type: 'string', format: 'uuid' } },
          userIds: { type: 'array', items: { type: 'string', format: 'uuid' } },
        },
      },
      UpdateProfileRequest: {
        type: 'object',
        properties: {
          productId: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          description: { type: 'string' },
          roleIds: { type: 'array', items: { type: 'string', format: 'uuid' } },
          userIds: { type: 'array', items: { type: 'string', format: 'uuid' } },
        },
      },
      Scope: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          tenant_id: { type: 'string', format: 'uuid' },
          product_id: { type: 'string', format: 'uuid', nullable: true },
          name: { type: 'string' },
          scope_type: { type: 'string', example: 'organization' },
          external_ref: { type: 'string', nullable: true },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time', nullable: true },
        },
      },
      ScopeDetail: {
        allOf: [
          { $ref: '#/components/schemas/Scope' },
          {
            type: 'object',
            properties: {
              assignedRoles: { type: 'array', items: { $ref: '#/components/schemas/RoleRef' } },
            },
          },
        ],
      },
      ScopeList: {
        allOf: [
          { $ref: '#/components/schemas/PaginatedMeta' },
          {
            type: 'object',
            properties: {
              items: { type: 'array', items: { $ref: '#/components/schemas/Scope' } },
            },
          },
        ],
      },
      CreateScopeRequest: {
        type: 'object',
        required: ['name', 'scopeType'],
        properties: {
          name: { type: 'string' },
          scopeType: { type: 'string', example: 'organization' },
          productId: { type: 'string', format: 'uuid' },
          externalRef: { type: 'string' },
          roleIds: { type: 'array', items: { type: 'string', format: 'uuid' } },
        },
      },
      UpdateScopeRequest: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          scopeType: { type: 'string' },
          productId: { type: 'string', format: 'uuid' },
          externalRef: { type: 'string' },
          roleIds: { type: 'array', items: { type: 'string', format: 'uuid' } },
        },
      },
      Policy: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          tenant_id: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          description: { type: 'string', nullable: true },
          effect: { type: 'string', enum: ['allow', 'deny'] },
          status: { type: 'string', enum: ['active', 'inactive', 'draft'] },
          priority: { type: 'integer' },
          conditions: { type: 'object', additionalProperties: true },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time', nullable: true },
        },
      },
      PolicyList: {
        allOf: [
          { $ref: '#/components/schemas/PaginatedMeta' },
          {
            type: 'object',
            properties: {
              items: { type: 'array', items: { $ref: '#/components/schemas/Policy' } },
            },
          },
        ],
      },
      CreatePolicyRequest: {
        type: 'object',
        required: ['name', 'effect'],
        properties: {
          name: { type: 'string' },
          description: { type: 'string' },
          effect: { type: 'string', enum: ['allow', 'deny'] },
          status: { type: 'string', enum: ['active', 'inactive', 'draft'] },
          priority: { type: 'integer' },
          conditions: { type: 'object', additionalProperties: true },
        },
      },
      UpdatePolicyRequest: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          description: { type: 'string' },
          effect: { type: 'string', enum: ['allow', 'deny'] },
          status: { type: 'string', enum: ['active', 'inactive', 'draft'] },
          priority: { type: 'integer' },
          conditions: { type: 'object', additionalProperties: true },
        },
      },
      AuthorizationEvaluateRequest: {
        type: 'object',
        required: ['product', 'resource', 'action'],
        properties: {
          product: { type: 'string', example: 'iam' },
          resource: { type: 'string', example: 'user' },
          action: { type: 'string', example: 'read' },
          resourceInstanceId: { type: 'string', format: 'uuid', nullable: true },
        },
      },
      AuthorizationEvaluateResponse: {
        type: 'object',
        properties: {
          decision: { type: 'string', enum: ['ALLOW', 'DENY'] },
          permissionKey: { type: 'string', example: 'iam.user.read' },
          allowed: { type: 'boolean' },
          effectivePermissions: { type: 'array', items: { type: 'string' } },
        },
      },
      MeResponse: {
        allOf: [
          { $ref: '#/components/schemas/UserDetail' },
          {
            type: 'object',
            properties: {
              effectivePermissions: { type: 'array', items: { type: 'string' } },
            },
          },
        ],
      },
      AuditLog: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          tenant_id: { type: 'string', format: 'uuid' },
          tenant_name: { type: 'string', nullable: true },
          event_type: { type: 'string', example: 'USER_CREATED' },
          message: { type: 'string', description: 'Human-readable summary for UI' },
          actor_user_id: { type: 'string', format: 'uuid', nullable: true },
          actor_username: { type: 'string', nullable: true },
          actor_display_name: { type: 'string', nullable: true },
          actor_ip: { type: 'string', nullable: true },
          target_user_id: { type: 'string', format: 'uuid', nullable: true },
          target_user_username: { type: 'string', nullable: true },
          target_user_display_name: { type: 'string', nullable: true },
          target_role_id: { type: 'string', format: 'uuid', nullable: true },
          target_role_name: { type: 'string', nullable: true },
          target_policy_id: { type: 'string', format: 'uuid', nullable: true },
          target_policy_name: { type: 'string', nullable: true },
          policy_matched_id: { type: 'string', format: 'uuid', nullable: true },
          policy_matched_name: { type: 'string', nullable: true },
          product_code: { type: 'string', nullable: true },
          product_name: { type: 'string', nullable: true },
          resource_code: { type: 'string', nullable: true },
          action_code: { type: 'string', nullable: true },
          permission_key: { type: 'string', nullable: true },
          decision: { type: 'string', nullable: true },
          reason: { type: 'string', nullable: true },
          occurred_at: { type: 'string', format: 'date-time' },
        },
      },
      AuditLogList: {
        allOf: [
          { $ref: '#/components/schemas/PaginatedMeta' },
          {
            type: 'object',
            properties: {
              items: { type: 'array', items: { $ref: '#/components/schemas/AuditLog' } },
            },
          },
        ],
      },
      DashboardKpis: {
        type: 'object',
        properties: {
          users: {
            type: 'object',
            properties: {
              active: { type: 'integer', example: 5 },
              total: { type: 'integer', example: 6 },
            },
          },
          roles: { type: 'integer', example: 5 },
          permissions: { type: 'integer', example: 10 },
          scopes: { type: 'integer', example: 5 },
          policies: {
            type: 'object',
            properties: {
              active: { type: 'integer', example: 3 },
              total: { type: 'integer', example: 4 },
            },
          },
          groups: { type: 'integer', example: 4 },
        },
      },
      DashboardAuditLogEntry: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          tenantId: { type: 'string', format: 'uuid' },
          eventType: { type: 'string' },
          message: { type: 'string', description: 'Human-readable summary for UI' },
          actorUserId: { type: 'string', format: 'uuid', nullable: true },
          actorUsername: { type: 'string', nullable: true },
          actorDisplayName: { type: 'string', nullable: true },
          targetUserId: { type: 'string', format: 'uuid', nullable: true },
          targetRoleId: { type: 'string', format: 'uuid', nullable: true },
          targetPolicyId: { type: 'string', format: 'uuid', nullable: true },
          productCode: { type: 'string', nullable: true },
          resourceCode: { type: 'string', nullable: true },
          actionCode: { type: 'string', nullable: true },
          permissionKey: { type: 'string', nullable: true },
          decision: { type: 'string', nullable: true },
          reason: { type: 'string', nullable: true },
          occurredAt: { type: 'string', format: 'date-time' },
        },
      },
      DashboardAuditLogList: {
        allOf: [
          { $ref: '#/components/schemas/PaginatedMeta' },
          {
            type: 'object',
            properties: {
              items: { type: 'array', items: { $ref: '#/components/schemas/DashboardAuditLogEntry' } },
            },
          },
        ],
      },
      LicenseCatalogProduct: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          code: { type: 'string', example: 'siem' },
          name: { type: 'string', example: 'SIEM' },
          legacy_product_id: { type: 'integer', example: 1 },
        },
      },
      LicenseProductCatalog: {
        type: 'object',
        properties: {
          products: { type: 'array', items: { $ref: '#/components/schemas/LicenseCatalogProduct' } },
        },
      },
      PlatformLicense: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          tenant_id: { type: 'string', format: 'uuid' },
          license_key: { type: 'string' },
          start_date: { type: 'string', format: 'date-time' },
          end_date: { type: 'string', format: 'date-time', nullable: true },
          grace_days: { type: 'integer', example: 7 },
          max_users: { type: 'integer' },
          current_users: { type: 'integer' },
          max_admins: { type: 'integer' },
          current_admins: { type: 'integer' },
          max_assets: { type: 'integer', nullable: true },
          current_assets: { type: 'integer' },
          status: {
            type: 'string',
            enum: ['issued', 'active', 'validated', 'expired', 'revoked'],
          },
          enforcement_mode: { type: 'string', enum: ['hard', 'soft'], example: 'hard' },
          metadata: { type: 'object', additionalProperties: true },
          renewal_count: { type: 'integer' },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
        },
      },
      SavePlatformLicenseRequest: {
        type: 'object',
        required: ['license_key'],
        properties: {
          license_key: { type: 'string' },
          start_date: { type: 'string', format: 'date-time' },
          end_date: { type: 'string', format: 'date-time', nullable: true },
          grace_days: { type: 'integer' },
          max_users: { type: 'integer' },
          max_admins: { type: 'integer' },
          max_assets: { type: 'integer' },
          current_users: { type: 'integer' },
          current_admins: { type: 'integer' },
          current_assets: { type: 'integer' },
          status: {
            type: 'string',
            enum: ['issued', 'active', 'validated', 'expired', 'revoked'],
          },
          enforcement_mode: { type: 'string', enum: ['hard', 'soft'] },
          metadata: { type: 'object', additionalProperties: true },
        },
      },
      PlatformLicenseEnvelope: {
        type: 'object',
        properties: {
          license: { $ref: '#/components/schemas/PlatformLicense' },
          message: { type: 'string', example: 'Platform license saved successfully' },
        },
      },
      ProductLicense: {
        type: 'object',
        description: 'Product license row plus formatted legacy product_id and storage_value_gb',
        properties: {
          license_id: { type: 'string', format: 'uuid' },
          id: { type: 'string', format: 'uuid' },
          tenant_id: { type: 'string', format: 'uuid' },
          license_key: { type: 'string' },
          product_id: { type: 'integer', description: 'Legacy product id for clients' },
          product_code: { type: 'string' },
          product_name: { type: 'string' },
          start_date: { type: 'string', format: 'date-time' },
          end_date: { type: 'string', format: 'date-time', nullable: true },
          grace_days: { type: 'integer' },
          status: {
            type: 'string',
            enum: ['issued', 'active', 'inactive', 'validated', 'expired', 'revoked'],
          },
          enforcement_mode: { type: 'string', enum: ['hard', 'soft'] },
          eps_value: { type: 'number', nullable: true },
          storage_value_gb: { type: 'number', nullable: true },
          max_users: { type: 'integer', nullable: true },
          max_assets: { type: 'integer', nullable: true },
          asset_scope: { type: 'string', nullable: true },
          domain_name: { type: 'string', nullable: true },
          metadata: { type: 'object', additionalProperties: true },
          renewal_count: { type: 'integer' },
          revoked_reason: { type: 'string', nullable: true },
        },
        additionalProperties: true,
      },
      ProductLicenseList: {
        type: 'object',
        properties: {
          licenses: { type: 'array', items: { $ref: '#/components/schemas/ProductLicense' } },
        },
      },
      CreateProductLicenseRequest: {
        type: 'object',
        required: ['license_key'],
        properties: {
          product_id: { type: 'integer', description: 'Legacy product id (or use product_code)' },
          product_code: { type: 'string' },
          license_key: { type: 'string' },
          start_date: { type: 'string', format: 'date-time' },
          end_date: { type: 'string', format: 'date-time' },
          grace_days: { type: 'integer' },
          status: {
            type: 'string',
            enum: ['issued', 'active', 'inactive', 'validated', 'expired', 'revoked'],
          },
          enforcement_mode: { type: 'string', enum: ['hard', 'soft'] },
          eps_value: { type: 'number' },
          storage_value: {
            type: 'string',
            description: 'Numeric MB/GB string or number (GB) — normalized server-side',
          },
          max_assets: { type: 'integer' },
          max_users: { type: 'integer' },
          asset_scope: { type: 'string' },
          domain_name: { type: 'string' },
          support_start_date: { type: 'string', format: 'date-time', nullable: true },
          support_end_date: { type: 'string', format: 'date-time', nullable: true },
          metadata: { type: 'object', additionalProperties: true },
        },
      },
      ProductLicenseMutationResponse: {
        type: 'object',
        properties: {
          message: { type: 'string' },
          license: { $ref: '#/components/schemas/ProductLicense' },
        },
      },
      RenewProductLicenseRequest: {
        type: 'object',
        description: 'At least one field required; product-specific rules apply via license-product-config',
        properties: {
          start_date: { type: 'string', format: 'date-time' },
          end_date: { type: 'string', format: 'date-time' },
          eps_value: { type: 'number' },
          storage_value: { type: 'string' },
          status: {
            type: 'string',
            enum: ['issued', 'active', 'inactive', 'validated', 'expired', 'revoked'],
          },
          max_assets: { type: 'integer' },
          max_users: { type: 'integer' },
          asset_scope: { type: 'string' },
          support_start_date: { type: 'string', format: 'date-time', nullable: true },
          support_end_date: { type: 'string', format: 'date-time', nullable: true },
        },
        additionalProperties: true,
      },
      RevokeProductLicenseRequest: {
        type: 'object',
        properties: {
          reason: { type: 'string' },
        },
      },
      ValidateProductLicenseRequest: {
        type: 'object',
        required: ['product_id', 'license_key'],
        properties: {
          product_id: { type: 'integer' },
          license_key: { type: 'string' },
        },
      },
      ValidateProductLicenseResponse: {
        type: 'object',
        properties: {
          valid: { type: 'boolean', example: true },
          license: { $ref: '#/components/schemas/ProductLicense' },
        },
      },
      LicenseAuditEntry: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          tenant_id: { type: 'string', format: 'uuid' },
          product_license_id: { type: 'string', format: 'uuid', nullable: true },
          product_id: { type: 'string', format: 'uuid', nullable: true },
          action: { type: 'string', example: 'ACTIVATE_PRODUCT_LICENSE' },
          performed_by: { type: 'string', format: 'uuid', nullable: true },
          username: { type: 'string', nullable: true },
          details: { type: 'object', additionalProperties: true },
          ip_address: { type: 'string', nullable: true },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
      LicenseAuditList: {
        type: 'object',
        properties: {
          logs: { type: 'array', items: { $ref: '#/components/schemas/LicenseAuditEntry' } },
        },
      },
    },
  },
  paths: {
    [`${API_PREFIX}/health`]: {
      get: {
        tags: ['Health'],
        summary: 'Health check',
        responses: {
          200: successResponse('#/components/schemas/HealthStatus'),
        },
      },
    },
    [`${API_PREFIX}/auth/login`]: {
      post: {
        tags: ['Auth'],
        summary: 'Login with email and password (tenant resolved from user)',
        description:
          'Failed attempts write `AUTHENTICATION_FAILURE` audit rows (`resource: auth`) with client IP and attempted email. Unknown users are logged under the platform tenant.',
        requestBody: jsonBody('#/components/schemas/LoginRequest'),
        responses: {
          200: successResponse('#/components/schemas/TokenResponse'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Invalid credentials'),
          403: errorResponse(403, 'Password expired (code PASSWORD_EXPIRED)'),
        },
      },
    },
    [`${API_PREFIX}/auth/password-reset/request`]: {
      post: {
        tags: ['Auth'],
        summary: 'Request password reset email (local users)',
        requestBody: jsonBody('#/components/schemas/PasswordResetRequest'),
        responses: {
          200: successResponse('#/components/schemas/PasswordResetRequestResponse'),
          400: errorResponse(400, 'Validation error'),
        },
      },
    },
    [`${API_PREFIX}/auth/password-reset/confirm`]: {
      post: {
        tags: ['Auth'],
        summary: 'Confirm password reset with token',
        requestBody: jsonBody('#/components/schemas/PasswordResetConfirmRequest'),
        responses: {
          200: successResponse('#/components/schemas/PasswordResetConfirmResponse'),
          400: errorResponse(400, 'Validation error'),
        },
      },
    },
    [`${API_PREFIX}/auth/ldap/login`]: {
      post: {
        tags: ['Auth'],
        summary: 'Login with LDAP/AD (provider resolved by loginDomain or providerId)',
        requestBody: jsonBody('#/components/schemas/LdapLoginRequest'),
        responses: {
          200: successResponse('#/components/schemas/TokenResponse'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Invalid credentials'),
          503: errorResponse(503, 'LDAP unavailable or not configured'),
        },
      },
    },
    [`${API_PREFIX}/auth/otp/request`]: {
      post: {
        tags: ['Auth'],
        summary: 'Request email OTP for passwordless login',
        description:
          'Unknown or inactive emails still record `AUTHENTICATION_FAILURE` under the platform tenant (same as password login).',
        requestBody: jsonBody('#/components/schemas/OtpRequest'),
        responses: {
          200: successResponse('#/components/schemas/OtpRequestResponse'),
          400: errorResponse(400, 'Validation error'),
          503: errorResponse(503, 'Notification engine unavailable'),
        },
      },
    },
    [`${API_PREFIX}/auth/otp/verify`]: {
      post: {
        tags: ['Auth'],
        summary: 'Verify email OTP and receive tokens',
        requestBody: jsonBody('#/components/schemas/OtpVerifyRequest'),
        responses: {
          200: successResponse('#/components/schemas/TokenResponse'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Invalid or expired code'),
        },
      },
    },
    [`${API_PREFIX}/auth/refresh`]: {
      post: {
        tags: ['Auth'],
        summary: 'Refresh access token',
        requestBody: jsonBody('#/components/schemas/RefreshRequest'),
        responses: {
          200: successResponse('#/components/schemas/TokenResponse'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Invalid refresh token'),
        },
      },
    },
    [`${API_PREFIX}/auth/logout`]: {
      post: {
        tags: ['Auth'],
        summary: 'Logout current session',
        security: bearerSecurity,
        responses: {
          200: successResponse('#/components/schemas/LogoutResponse'),
          401: errorResponse(401, 'Unauthorized'),
        },
      },
    },
    [`${API_PREFIX}/auth/me`]: {
      get: {
        tags: ['Auth'],
        summary: 'Get current authenticated user',
        description:
          '`roles` is the union of roles assigned directly to the user and roles inherited from assigned profiles and groups. `effectivePermissions` is resolved from the same set. User admin GET `/users/{id}` still returns only direct `user_roles`.',
        security: bearerSecurity,
        responses: {
          200: successResponse('#/components/schemas/MeResponse'),
          401: errorResponse(401, 'Unauthorized'),
        },
      },
    },
    ...crudPaths({
      tag: 'Users',
      basePath: `${API_PREFIX}/users`,
      resourceSchema: '#/components/schemas/UserDetail',
      listSchema: '#/components/schemas/UserList',
      createBodySchema: '#/components/schemas/CreateUserRequest',
      updateBodySchema: '#/components/schemas/UpdateUserRequest',
      tenantScoped: true,
    }),
    [`${API_PREFIX}/tenants`]: {
      get: {
        tags: ['Tenants'],
        summary: 'List all tenants (platform admin)',
        description:
          'Requires `cybersio.tenant.read`. Lists tenants across the platform — not scoped to the caller tenant only.',
        security: bearerSecurity,
        parameters: [
          ...paginationQuery,
          { name: 'search', in: 'query', schema: { type: 'string' } },
          {
            name: 'status',
            in: 'query',
            schema: { type: 'string', enum: ['active', 'inactive', 'suspended'] },
          },
        ],
        responses: {
          200: successResponse('#/components/schemas/TenantList'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
      post: {
        tags: ['Tenants'],
        summary: 'Create tenant',
        description:
          'Requires `cybersio.tenant.create`. Creates a tenant, seeds a `TENANT_ADMIN` role, and optionally provisions an initial admin user.',
        security: bearerSecurity,
        requestBody: jsonBody('#/components/schemas/CreateTenantRequest'),
        responses: {
          201: createdResponse('#/components/schemas/TenantCreated'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          409: errorResponse(409, 'Conflict'),
        },
      },
    },
    [`${API_PREFIX}/tenants/{id}`]: {
      get: {
        tags: ['Tenants'],
        summary: 'Get tenant by ID',
        security: bearerSecurity,
        parameters: [idParam],
        responses: {
          200: successResponse('#/components/schemas/Tenant'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          404: errorResponse(404, 'Not found'),
        },
      },
      patch: {
        tags: ['Tenants'],
        summary: 'Update tenant (incl. session idle timeout & max concurrent logins)',
        description:
          'Set `settings.session.idle_timeout_seconds` and `settings.session.max_concurrent_sessions` via PATCH body. Requires `cybersio.tenant.update`. `settings` replaces the full JSON — merge on the client if you keep other keys. Affects new requests immediately; existing sessions use updated idle limit on next API call.',
        security: bearerSecurity,
        parameters: [idParam],
        requestBody: jsonBody('#/components/schemas/UpdateTenantRequest'),
        responses: {
          200: successResponse('#/components/schemas/Tenant'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          404: errorResponse(404, 'Not found'),
          409: errorResponse(409, 'Conflict'),
        },
      },
      delete: {
        tags: ['Tenants'],
        summary: 'Delete tenant (soft)',
        description: 'Soft-deletes the tenant. Cannot delete the tenant you are currently logged into.',
        security: bearerSecurity,
        parameters: [idParam],
        responses: {
          200: successResponse('#/components/schemas/DeletedResponse'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          404: errorResponse(404, 'Not found'),
        },
      },
    },
    ...crudPaths({
      tag: 'Roles',
      basePath: `${API_PREFIX}/roles`,
      resourceSchema: '#/components/schemas/RoleDetail',
      listSchema: '#/components/schemas/RoleList',
      createBodySchema: '#/components/schemas/CreateRoleRequest',
      updateBodySchema: '#/components/schemas/UpdateRoleRequest',
      tenantScoped: true,
      listExtraParameters: productListQueries,
    }),
    [`${API_PREFIX}/roles/by-permission-keys`]: {
      post: {
        tags: ['Roles'],
        summary: 'Create role with permission keys in every tenant',
        description:
          'Provisions the same role in **all** non-deleted tenants. Body uses `productName` (display name) and `permissionKeys` instead of `productId` / `permissionIds`. ' +
          'Authorize with platform super-admin bearer, or with header `x-auth-v2-service-key` (`PERMISSION_CATALOG_SERVICE_API_KEY`) and no bearer. ' +
          '**400** `VALIDATION_ERROR`: `productName is required`, `Unknown product name: …`, `Unknown or disabled permission keys: …`, or keys not linked to that product. ' +
          'Tenants that already have the same role name for that product are listed in `skipped` (others still created).',
        security: catalogCreateSecurity,
        parameters: [catalogServiceKeyHeader],
        requestBody: jsonBody('#/components/schemas/CreateRoleByPermissionKeysRequest'),
        responses: {
          201: createdResponse('#/components/schemas/CreateRoleByPermissionKeysResult'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          409: errorResponse(409, 'Conflict'),
        },
      },
    },
    [`${API_PREFIX}/permissions/meta/actions`]: {
      get: {
        tags: ['Permissions'],
        summary: 'List catalog action codes',
        description: 'Requires `cybersio.permission.read`.',
        security: bearerSecurity,
        responses: {
          200: successResponse('#/components/schemas/PermissionMetaActions'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
    },
    [`${API_PREFIX}/permissions/meta/products`]: {
      get: {
        tags: ['Permissions'],
        summary: 'List products for permission catalog',
        description: 'Authenticated session required; does not require `cybersio.permission.read`.',
        security: bearerSecurity,
        responses: {
          200: successResponse('#/components/schemas/PermissionMetaProducts'),
          401: errorResponse(401, 'Unauthorized'),
        },
      },
    },
    [`${API_PREFIX}/permissions`]: {
      get: {
        tags: ['Permissions'],
        summary: 'List permissions',
        description:
          'Global permission catalog (not tenant-scoped). Product filter uses the same query params as GET `/roles` and GET `/profiles`. Requires `cybersio.permission.read`. Omits platform-only keys (`cybersio.tenant.*`, `cybersio.permission.create`, `cybersio.permission.delete`) from list and get-by-id results for all callers, including platform SUPER_ADMIN.',
        security: bearerSecurity,
        parameters: [
          ...paginationQuery,
          ...productListQueries,
          { name: 'search', in: 'query', schema: { type: 'string' } },
          {
            name: 'status',
            in: 'query',
            schema: { type: 'string', enum: ['enabled', 'disabled', 'all'] },
            description: 'Omit for enabled only; `all` includes disabled; `disabled` only disabled.',
          },
          {
            name: 'all',
            in: 'query',
            schema: { type: 'string', enum: ['true'] },
            description: 'If true, returns up to 10000 rows (role permission pickers).',
          },
        ],
        responses: {
          200: successResponse('#/components/schemas/PermissionList'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
      post: {
        tags: ['Permissions'],
        summary: 'Create permission catalog entry',
        description:
          'Creates `{productCode}.{resource}.{action}`. Authorize with a user access token that has `cybersio.permission.create` or `{product}.permission.create`, or with header `x-auth-v2-service-key` (`PERMISSION_CATALOG_SERVICE_API_KEY`) and no bearer. The same key is accepted on POST `/permission` and POST `/permissions/batch`. On success, backfills `SUPER_ADMIN` and `TENANT_ADMIN` `role_permissions` for the new catalog entry (same sync as startup seed).',
        security: catalogCreateSecurity,
        parameters: [catalogServiceKeyHeader],
        requestBody: jsonBody('#/components/schemas/CreatePermissionRequest'),
        responses: {
          201: createdResponse('#/components/schemas/Permission'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          409: errorResponse(409, 'Conflict'),
        },
      },
    },
    [`${API_PREFIX}/permissions/batch`]: {
      post: {
        tags: ['Permissions'],
        summary: 'Create multiple permission catalog entries',
        description:
          'Same rules as single create per item for bearer tokens. With `x-auth-v2-service-key`, each `permissions[]` entry is normalized (including tbSOAR snake_case batch rows where `description` is the canonical key) and upserted idempotently. Processes up to 100 entries; failures are returned in `errors` without rolling back successful rows. When at least one row is created/upserted, runs `SUPER_ADMIN` / `TENANT_ADMIN` role permission backfill.',
        security: catalogCreateSecurity,
        parameters: [catalogServiceKeyHeader],
        requestBody: jsonBody('#/components/schemas/CreatePermissionsBulkRequest'),
        responses: {
          201: successResponse('#/components/schemas/CreatePermissionsBulkResponse', 'At least one permission created'),
          400: errorResponse(400, 'Invalid body or all items failed'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
    },
    [`${API_PREFIX}/permission`]: {
      post: {
        tags: ['Permissions'],
        summary: 'Create permission catalog entry',
        description:
          'Alias of POST `/permissions`. Same body and the same `x-auth-v2-service-key` or bearer access token.',
        security: catalogCreateSecurity,
        parameters: [catalogServiceKeyHeader],
        requestBody: jsonBody('#/components/schemas/CreatePermissionRequest'),
        responses: {
          201: createdResponse('#/components/schemas/Permission'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          409: errorResponse(409, 'Conflict'),
        },
      },
    },
    [`${API_PREFIX}/permissions/seed`]: {
      post: {
        tags: ['Permissions'],
        summary: 'Seed permission catalog',
        description:
          'Always upserts IAM static catalog (tbSIEM, tbNAC, CyberSIO). Optional `permissions` adds product-specific rows: tbSOAR snake_case batch rows (or permission_key strings) are upserted idempotently; camelCase `{ productCode, resourceCode, actionCode }` rows use the same create rules as POST `/permissions` (duplicate keys return per-item errors, not a rolled-back batch). Optional `purgeTbsoar: true` removes all `tbsoar.*` rows before seeding. Other tools may call with an empty body to refresh only the static catalog. Requires super admin, or `x-auth-v2-service-key`.',
        security: catalogCreateSecurity,
        parameters: [catalogServiceKeyHeader],
        requestBody: {
          required: false,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  permissions: {
                    type: 'array',
                    description:
                      'Extra catalog rows to upsert after static seed (tbSOAR permissions.json). Each entry may be a permission_key string, camelCase create fields, or snake_case batch rows (`product_code`, `resource_code`, `action_code`, `description` = canonical key).',
                    items: {
                      oneOf: [
                        { type: 'string' },
                        { $ref: '#/components/schemas/CreatePermissionRequest' },
                        {
                          type: 'object',
                          properties: {
                            product_code: { type: 'string' },
                            resource_code: { type: 'string' },
                            action_code: { type: 'string' },
                            description: { type: 'string' },
                            resource_name: { type: 'string' },
                            product_name: { type: 'string' },
                            is_enabled: { type: 'boolean' },
                          },
                        },
                      ],
                    },
                  },
                  purgeTbsoar: {
                    type: 'boolean',
                    default: false,
                    description: 'When true, remove all tbsoar.* catalog permissions (and role links) before seeding.',
                  },
                  purgeLegacyTbiam: { type: 'boolean', default: true },
                  syncRoles: { type: 'boolean', default: true },
                },
              },
            },
          },
        },
        responses: {
          200: successResponse('#/components/schemas/PermissionCatalogSeedResult'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
    },
    [`${API_PREFIX}/permissions/{id}`]: {
      get: {
        tags: ['Permissions'],
        summary: 'Get permission by ID',
        security: bearerSecurity,
        parameters: [idParam],
        responses: {
          200: successResponse('#/components/schemas/Permission'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          404: errorResponse(404, 'Not found'),
        },
      },
      patch: {
        tags: ['Permissions'],
        summary: 'Update permission',
        description:
          'Update description and enabled flag only. Requires product-scoped `permission.update` for the permission’s product.',
        security: bearerSecurity,
        parameters: [idParam],
        requestBody: jsonBody('#/components/schemas/UpdatePermissionRequest'),
        responses: {
          200: successResponse('#/components/schemas/Permission'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          404: errorResponse(404, 'Not found'),
        },
      },
      delete: {
        tags: ['Permissions'],
        summary: 'Delete permission',
        description:
          'Removes catalog entry and role links. Requires product-scoped `permission.delete`.',
        security: bearerSecurity,
        parameters: [idParam],
        responses: {
          200: successResponse('#/components/schemas/DeletedResponse'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          404: errorResponse(404, 'Not found'),
        },
      },
    },
    ...crudPaths({
      tag: 'Groups',
      basePath: `${API_PREFIX}/groups`,
      resourceSchema: '#/components/schemas/GroupDetail',
      listSchema: '#/components/schemas/GroupList',
      createBodySchema: '#/components/schemas/CreateGroupRequest',
      updateBodySchema: '#/components/schemas/UpdateGroupRequest',
    }),
    ...crudPaths({
      tag: 'Profiles',
      basePath: `${API_PREFIX}/profiles`,
      resourceSchema: '#/components/schemas/Profile',
      listSchema: '#/components/schemas/ProfileList',
      createBodySchema: '#/components/schemas/CreateProfileRequest',
      updateBodySchema: '#/components/schemas/UpdateProfileRequest',
      listExtraParameters: productListQueries,
    }),
    [`${API_PREFIX}/scopes`]: {
      get: {
        tags: ['Scopes'],
        summary: 'List scopes',
        security: bearerSecurity,
        parameters: [
          ...paginationQuery,
          { name: 'productId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'type', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          200: successResponse('#/components/schemas/ScopeList'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
      post: {
        tags: ['Scopes'],
        summary: 'Create scope',
        security: bearerSecurity,
        requestBody: jsonBody('#/components/schemas/CreateScopeRequest'),
        responses: {
          201: createdResponse('#/components/schemas/Scope'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
    },
    [`${API_PREFIX}/scopes/{id}`]: {
      get: {
        tags: ['Scopes'],
        summary: 'Get scope by ID',
        security: bearerSecurity,
        parameters: [idParam],
        responses: {
          200: successResponse('#/components/schemas/ScopeDetail'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          404: errorResponse(404, 'Not found'),
        },
      },
      patch: {
        tags: ['Scopes'],
        summary: 'Update scope',
        security: bearerSecurity,
        parameters: [idParam],
        requestBody: jsonBody('#/components/schemas/UpdateScopeRequest'),
        responses: {
          200: successResponse('#/components/schemas/Scope'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          404: errorResponse(404, 'Not found'),
        },
      },
      delete: {
        tags: ['Scopes'],
        summary: 'Delete scope',
        security: bearerSecurity,
        parameters: [idParam],
        responses: {
          200: successResponse('#/components/schemas/DeletedResponse'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          404: errorResponse(404, 'Not found'),
        },
      },
    },
    [`${API_PREFIX}/policies/password`]: {
      get: {
        tags: ['Policies'],
        summary: 'Get tenant password policy (complexity and rotation)',
        security: bearerSecurity,
        responses: {
          200: successResponse('#/components/schemas/PasswordPolicyResponse'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
      patch: {
        tags: ['Policies'],
        summary: 'Update tenant password policy',
        security: bearerSecurity,
        requestBody: jsonBody('#/components/schemas/PasswordPolicySettings'),
        responses: {
          200: successResponse('#/components/schemas/PasswordPolicyResponse'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
    },
    [`${API_PREFIX}/policies`]: {
      get: {
        tags: ['Policies'],
        summary: 'List policies',
        security: bearerSecurity,
        parameters: [
          ...paginationQuery,
          {
            name: 'status',
            in: 'query',
            schema: { type: 'string', enum: ['active', 'inactive', 'draft'] },
          },
        ],
        responses: {
          200: successResponse('#/components/schemas/PolicyList'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
      post: {
        tags: ['Policies'],
        summary: 'Create policy',
        security: bearerSecurity,
        requestBody: jsonBody('#/components/schemas/CreatePolicyRequest'),
        responses: {
          201: createdResponse('#/components/schemas/Policy'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
    },
    [`${API_PREFIX}/policies/{id}`]: {
      get: {
        tags: ['Policies'],
        summary: 'Get policy by ID',
        security: bearerSecurity,
        parameters: [idParam],
        responses: {
          200: successResponse('#/components/schemas/Policy'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          404: errorResponse(404, 'Not found'),
        },
      },
      patch: {
        tags: ['Policies'],
        summary: 'Update policy',
        security: bearerSecurity,
        parameters: [idParam],
        requestBody: jsonBody('#/components/schemas/UpdatePolicyRequest'),
        responses: {
          200: successResponse('#/components/schemas/Policy'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          404: errorResponse(404, 'Not found'),
        },
      },
      delete: {
        tags: ['Policies'],
        summary: 'Delete policy',
        security: bearerSecurity,
        parameters: [idParam],
        responses: {
          200: successResponse('#/components/schemas/DeletedResponse'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          404: errorResponse(404, 'Not found'),
        },
      },
    },
    [`${API_PREFIX}/authorization/evaluate`]: {
      post: {
        tags: ['Authorization'],
        summary: 'Evaluate authorization for current user',
        security: bearerSecurity,
        requestBody: jsonBody('#/components/schemas/AuthorizationEvaluateRequest'),
        responses: {
          200: successResponse('#/components/schemas/AuthorizationEvaluateResponse'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
    },
    [`${API_PREFIX}/dashboard/kpis`]: {
      get: {
        tags: ['Dashboard'],
        summary: 'Dashboard KPI counts for scoped tenant',
        security: bearerSecurity,
        parameters: [tenantScopeQuery],
        responses: {
          200: successResponse('#/components/schemas/DashboardKpis'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
    },
    [`${API_PREFIX}/dashboard/audit-logs`]: {
      get: {
        tags: ['Dashboard'],
        summary: 'Audit logs with human-readable messages (all event types)',
        security: bearerSecurity,
        parameters: [
          tenantScopeQuery,
          ...paginationQuery,
          { name: 'eventType', in: 'query', schema: { type: 'string' } },
          { name: 'actorUserId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'decision', in: 'query', schema: { type: 'string' } },
          { name: 'occurredFrom', in: 'query', schema: { type: 'string', format: 'date-time' } },
          { name: 'occurredTo', in: 'query', schema: { type: 'string', format: 'date-time' } },
        ],
        responses: {
          200: successResponse('#/components/schemas/DashboardAuditLogList'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
    },
    [`${API_PREFIX}/audit-logs/export`]: {
      get: {
        tags: ['Audit'],
        summary: 'Export audit logs as CSV or PDF',
        description:
          'Requires `cybersio.audit_log.export`. `columns` is a comma-separated list of keys; omit it to include every column. At most 5000 rows are exported (newest first). `X-Export-Truncated: true` when more rows exist.',
        security: bearerSecurity,
        parameters: [
          tenantScopeQuery,
          {
            name: 'format',
            in: 'query',
            required: true,
            schema: { type: 'string', enum: ['csv', 'pdf'] },
          },
          {
            name: 'columns',
            in: 'query',
            schema: { type: 'string' },
            description: `Comma-separated column keys. Allowed: ${AUDIT_EXPORT_COLUMN_KEYS.join(', ')}`,
          },
          { name: 'eventType', in: 'query', schema: { type: 'string' } },
          { name: 'actorUserId', in: 'query', schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          200: {
            description: 'File download',
            headers: {
              'Content-Disposition': { schema: { type: 'string' } },
              'X-Export-Truncated': { schema: { type: 'string', enum: ['true'] } },
            },
            content: {
              'text/csv': { schema: { type: 'string', format: 'binary' } },
              'application/pdf': { schema: { type: 'string', format: 'binary' } },
            },
          },
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
    },
    [`${API_PREFIX}/audit-logs`]: {
      get: {
        tags: ['Audit'],
        summary: 'List audit logs (raw rows)',
        security: bearerSecurity,
        parameters: [
          tenantScopeQuery,
          ...paginationQuery,
          { name: 'eventType', in: 'query', schema: { type: 'string' } },
          { name: 'actorUserId', in: 'query', schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          200: successResponse('#/components/schemas/AuditLogList'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
    },
    [`${API_PREFIX}/ldap/providers`]: {
      get: {
        tags: ['LDAP'],
        summary: 'List LDAP/AD providers for scoped tenant (no secrets)',
        security: bearerSecurity,
        parameters: [tenantScopeQuery],
        responses: {
          200: successResponse('#/components/schemas/LdapProviderList'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
      post: {
        tags: ['LDAP'],
        summary: 'Create LDAP/AD provider for scoped tenant',
        security: bearerSecurity,
        parameters: [tenantScopeQuery],
        requestBody: jsonBody('#/components/schemas/CreateLdapProviderRequest'),
        responses: {
          201: createdResponse('#/components/schemas/LdapProvider'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          409: errorResponse(409, 'Conflict'),
        },
      },
    },
    [`${API_PREFIX}/ldap/providers/{id}`]: {
      get: {
        tags: ['LDAP'],
        summary: 'Get LDAP provider by id',
        security: bearerSecurity,
        parameters: [tenantScopeQuery, idParam],
        responses: {
          200: successResponse('#/components/schemas/LdapProvider'),
          404: errorResponse(404, 'Not found'),
        },
      },
      patch: {
        tags: ['LDAP'],
        summary: 'Update LDAP provider (omit bindPassword to keep existing)',
        security: bearerSecurity,
        parameters: [tenantScopeQuery, idParam],
        requestBody: jsonBody('#/components/schemas/UpdateLdapProviderRequest'),
        responses: {
          200: successResponse('#/components/schemas/LdapProvider'),
          400: errorResponse(400, 'Validation error'),
          404: errorResponse(404, 'Not found'),
        },
      },
      delete: {
        tags: ['LDAP'],
        summary: 'Soft-delete LDAP provider and soft-delete synced LDAP users',
        security: bearerSecurity,
        parameters: [tenantScopeQuery, idParam],
        responses: {
          200: successResponse('#/components/schemas/DeletedResponse'),
          404: errorResponse(404, 'Not found'),
        },
      },
    },
    [`${API_PREFIX}/ldap/providers/{id}/sync`]: {
      post: {
        tags: ['LDAP'],
        summary: 'Run directory sync for one LDAP provider now',
        description:
          'Pulls users from AD (email + company→organization), upserts into the tenant, soft-deletes users missing from AD. Also runs periodically via LDAP_SYNC_INTERVAL_MS.',
        security: bearerSecurity,
        parameters: [tenantScopeQuery, idParam],
        responses: {
          200: {
            description: 'Sync stats',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    data: {
                      type: 'object',
                      properties: {
                        created: { type: 'integer', example: 12 },
                        updated: { type: 'integer', example: 40 },
                        skipped: { type: 'integer', example: 1 },
                        removed: { type: 'integer', example: 2 },
                        searched: { type: 'integer', example: 54 },
                      },
                    },
                  },
                },
              },
            },
          },
          400: errorResponse(400, 'Validation error'),
          404: errorResponse(404, 'Not found'),
        },
      },
    },
    [`${API_PREFIX}/licenses/products`]: {
      get: {
        tags: ['License'],
        summary: 'List licenseable products (catalog)',
        security: bearerSecurity,
        responses: {
          200: successResponse('#/components/schemas/LicenseProductCatalog'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Super admin required'),
        },
      },
      post: {
        tags: ['License'],
        summary: 'Create a product license for scoped tenant',
        security: bearerSecurity,
        parameters: [tenantScopeQuery],
        requestBody: jsonBody('#/components/schemas/CreateProductLicenseRequest'),
        responses: {
          201: createdResponse('#/components/schemas/ProductLicenseMutationResponse'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Super admin required'),
        },
      },
    },
    [`${API_PREFIX}/licenses/platform`]: {
      get: {
        tags: ['License'],
        summary: 'Get latest platform license for scoped tenant',
        description:
          'Returns platform license fields. `current_admins` is the live count of active admin-seat users (never negative).',
        security: bearerSecurity,
        parameters: [tenantScopeQuery],
        responses: {
          200: successResponse('#/components/schemas/PlatformLicenseEnvelope'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Super admin required'),
          404: errorResponse(404, 'Platform license not found'),
        },
      },
      post: {
        tags: ['License'],
        summary: 'Create or upsert platform license for scoped tenant',
        security: bearerSecurity,
        parameters: [tenantScopeQuery],
        requestBody: jsonBody('#/components/schemas/SavePlatformLicenseRequest'),
        responses: {
          201: createdResponse('#/components/schemas/PlatformLicenseEnvelope'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Super admin required'),
        },
      },
    },
    [`${API_PREFIX}/licenses/utilization`]: {
      get: {
        tags: ['License'],
        summary: 'List product licenses (utilization view)',
        security: bearerSecurity,
        parameters: [tenantScopeQuery],
        responses: {
          200: successResponse('#/components/schemas/ProductLicenseList'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Super admin required'),
        },
      },
    },
    [`${API_PREFIX}/licenses/audit`]: {
      get: {
        tags: ['License'],
        summary: 'License audit log for scoped tenant',
        security: bearerSecurity,
        parameters: [
          tenantScopeQuery,
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 } },
          { name: 'offset', in: 'query', schema: { type: 'integer', minimum: 0, default: 0 } },
        ],
        responses: {
          200: successResponse('#/components/schemas/LicenseAuditList'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Super admin required'),
        },
      },
    },
    [`${API_PREFIX}/licenses/my`]: {
      get: {
        tags: ['License'],
        summary: 'Active/validated product licenses for scoped tenant',
        security: bearerSecurity,
        parameters: [tenantScopeQuery],
        responses: {
          200: successResponse('#/components/schemas/ProductLicenseList'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Super admin required'),
        },
      },
    },
    [`${API_PREFIX}/licenses/validate`]: {
      post: {
        tags: ['License'],
        summary: 'Validate product license key for a legacy product id',
        security: bearerSecurity,
        parameters: [tenantScopeQuery],
        requestBody: jsonBody('#/components/schemas/ValidateProductLicenseRequest'),
        responses: {
          200: successResponse('#/components/schemas/ValidateProductLicenseResponse'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Super admin required'),
          404: errorResponse(404, 'License not valid'),
        },
      },
    },
    [`${API_PREFIX}/licenses`]: {
      get: {
        tags: ['License'],
        summary: 'List all product licenses for scoped tenant',
        security: bearerSecurity,
        parameters: [tenantScopeQuery],
        responses: {
          200: successResponse('#/components/schemas/ProductLicenseList'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Super admin required'),
        },
      },
    },
    [`${API_PREFIX}/licenses/{id}`]: {
      get: {
        tags: ['License'],
        summary: 'Get product license by id',
        security: bearerSecurity,
        parameters: [tenantScopeQuery, idParam],
        responses: {
          200: successResponse('#/components/schemas/ProductLicenseMutationResponse'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Super admin required'),
          404: errorResponse(404, 'Not found'),
        },
      },
    },
    [`${API_PREFIX}/licenses/{id}/activate`]: {
      patch: {
        tags: ['License'],
        summary: 'Activate product license',
        security: bearerSecurity,
        parameters: [tenantScopeQuery, idParam],
        responses: {
          200: successResponse('#/components/schemas/ProductLicenseMutationResponse'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Super admin required'),
          404: errorResponse(404, 'Not found'),
        },
      },
    },
    [`${API_PREFIX}/licenses/{id}/deactivate`]: {
      patch: {
        tags: ['License'],
        summary: 'Deactivate product license',
        security: bearerSecurity,
        parameters: [tenantScopeQuery, idParam],
        responses: {
          200: successResponse('#/components/schemas/ProductLicenseMutationResponse'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Super admin required'),
          404: errorResponse(404, 'Not found'),
        },
      },
    },
    [`${API_PREFIX}/licenses/{id}/renew`]: {
      patch: {
        tags: ['License'],
        summary: 'Renew or patch product license fields',
        security: bearerSecurity,
        parameters: [tenantScopeQuery, idParam],
        requestBody: jsonBody('#/components/schemas/RenewProductLicenseRequest'),
        responses: {
          200: successResponse('#/components/schemas/ProductLicenseMutationResponse'),
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Super admin required'),
          404: errorResponse(404, 'Not found'),
        },
      },
    },
    [`${API_PREFIX}/licenses/{id}/revoke`]: {
      patch: {
        tags: ['License'],
        summary: 'Revoke product license',
        security: bearerSecurity,
        parameters: [tenantScopeQuery, idParam],
        requestBody: jsonBody('#/components/schemas/RevokeProductLicenseRequest', false),
        responses: {
          200: successResponse('#/components/schemas/ProductLicenseMutationResponse'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Super admin required'),
          404: errorResponse(404, 'Not found'),
        },
      },
    },
    [`${API_PREFIX}/licenses/{id}/expire`]: {
      patch: {
        tags: ['License'],
        summary: 'Mark product license as expired',
        security: bearerSecurity,
        parameters: [tenantScopeQuery, idParam],
        responses: {
          200: successResponse('#/components/schemas/ProductLicenseMutationResponse'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Super admin required'),
          404: errorResponse(404, 'Not found'),
        },
      },
    },
    [`${API_PREFIX}/notifications/emailSetup`]: {
      get: {
        tags: ['Notifications'],
        summary: 'Get email setup (proxied to notification engine)',
        security: bearerSecurity,
        responses: {
          200: { description: 'Notification engine envelope' },
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
      post: {
        tags: ['Notifications'],
        summary: 'Save email SMTP setup (proxied)',
        security: bearerSecurity,
        requestBody: jsonBody({ type: 'object', additionalProperties: true }),
        responses: {
          200: { description: 'Notification engine envelope' },
          400: errorResponse(400, 'Validation error'),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
    },
    [`${API_PREFIX}/notifications/emails`]: {
      post: {
        tags: ['Notifications'],
        summary: 'Send email (proxied)',
        security: bearerSecurity,
        requestBody: jsonBody({ type: 'object', additionalProperties: true }),
        responses: {
          200: { description: 'Notification engine envelope' },
          202: { description: 'Accepted async send' },
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
    },
    [`${API_PREFIX}/notifications/smsSetup`]: {
      get: {
        tags: ['Notifications'],
        summary: 'Get SMS setup (proxied)',
        security: bearerSecurity,
        responses: {
          200: { description: 'Notification engine envelope' },
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
      post: {
        tags: ['Notifications'],
        summary: 'Save SMS setup (proxied)',
        security: bearerSecurity,
        requestBody: jsonBody({ type: 'object', additionalProperties: true }),
        responses: {
          200: { description: 'Notification engine envelope' },
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
    },
    [`${API_PREFIX}/notifications/sms`]: {
      post: {
        tags: ['Notifications'],
        summary: 'Send SMS (proxied)',
        security: bearerSecurity,
        requestBody: jsonBody({ type: 'object', additionalProperties: true }),
        responses: {
          202: { description: 'SMS queued' },
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
        },
      },
    },
  },
};
