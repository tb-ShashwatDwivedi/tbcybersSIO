const path = require('path');
const fs = require('fs');
const swaggerJsdoc = require('swagger-jsdoc');

const gatewayName = process.env.GATEWAY_NAME || 'cybersio-api-gateway';
const gatewayVersion = process.env.GATEWAY_VERSION || '1.0.0';
const defaultPort = process.env.PORT || 8080;

const swaggerDefinition = {
  openapi: '3.0.3',
  info: {
    title: `${gatewayName} API`,
    version: gatewayVersion,
    description:
      'API Gateway for Cybersio Microservices Architecture. ' +
      'Native gateway routes are documented below; proxied microservice traffic is forwarded to upstream services.',
  },
  servers: [
    {
      url: process.env.SWAGGER_SERVER_URL || `http://localhost:${defaultPort}`,
      description: 'API Gateway',
    },
  ],
  tags: [
    { name: 'Gateway', description: 'Health, diagnostics, and gateway metadata' },
    { name: 'Authentication', description: 'User auth, SSO, and session management' },
    { name: 'License', description: 'Platform and product license management' },
    { name: 'LDAP', description: 'LDAP / Active Directory sync' },
    { name: 'Assets', description: 'Asset inventory' },
    { name: 'Audit Logs', description: 'Cybersio audit log queries' },
    { name: 'Third Party', description: 'Third-party URL registry' },
    {
      name: 'Notifications',
      description: 'Notification recipient addresses (email, SMS) for alerting',
    },
    { name: 'Proxies', description: 'Reverse-proxy routes to downstream microservices' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'JWT access token from POST /api/auth/login or SSO flow',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          code: { type: 'string' },
          message: { type: 'string' },
        },
      },
      SuccessResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          message: { type: 'string' },
        },
      },
      NotificationRecipientChannel: {
        type: 'string',
        enum: ['email', 'sms'],
      },
      NotificationRecipient: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          user_id: { type: 'string', format: 'uuid', nullable: true },
          user_name: { type: 'string', maxLength: 100, nullable: true },
          channel: { $ref: '#/components/schemas/NotificationRecipientChannel' },
          address: { type: 'string' },
          display_name: { type: 'string', nullable: true },
          is_active: { type: 'boolean' },
          sort_order: { type: 'integer', minimum: 0 },
          metadata: { type: 'object', additionalProperties: true },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
          deleted_at: { type: 'string', format: 'date-time', nullable: true },
          created_by: { type: 'string', format: 'uuid', nullable: true },
          updated_by: { type: 'string', format: 'uuid', nullable: true },
        },
      },
      NotificationRecipientCreateBody: {
        type: 'object',
        required: ['channel', 'address'],
        properties: {
          user_id: { type: 'string', format: 'uuid', nullable: true },
          user_name: { type: 'string', maxLength: 100, nullable: true },
          channel: { $ref: '#/components/schemas/NotificationRecipientChannel' },
          address: { type: 'string' },
          display_name: { type: 'string', nullable: true },
          is_active: { type: 'boolean', default: true },
          sort_order: { type: 'integer', minimum: 0, default: 0 },
          metadata: { type: 'object', additionalProperties: true, default: {} },
        },
      },
      NotificationRecipientPatchBody: {
        type: 'object',
        properties: {
          user_id: { type: 'string', format: 'uuid', nullable: true },
          user_name: { type: 'string', maxLength: 100, nullable: true },
          channel: { $ref: '#/components/schemas/NotificationRecipientChannel' },
          address: { type: 'string' },
          display_name: { type: 'string', nullable: true },
          is_active: { type: 'boolean' },
          sort_order: { type: 'integer', minimum: 0 },
          metadata: { type: 'object', additionalProperties: true },
        },
      },
      NotificationRecipientListResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          count: { type: 'integer' },
          data: {
            type: 'array',
            items: { $ref: '#/components/schemas/NotificationRecipient' },
          },
        },
      },
      NotificationRecipientItemResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          data: { $ref: '#/components/schemas/NotificationRecipient' },
        },
      },
      NotificationRecipientMutationResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string' },
          data: { $ref: '#/components/schemas/NotificationRecipient' },
        },
      },
      NotificationRecipientValidationError: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          error: { type: 'string', example: 'Validation failed' },
          details: {
            type: 'array',
            items: { type: 'object' },
          },
        },
      },
    },
  },
};

const resolveSwaggerApiPaths = () => {
  const candidateDirs = [
    path.join(__dirname, '../docs/swagger'),
    path.join(__dirname, 'docs/swagger'),
    path.join(process.cwd(), 'src/docs/swagger'),
    path.join(process.cwd(), 'docs/swagger'),
  ];

  const docsDir = candidateDirs.find((dir) => fs.existsSync(dir));
  if (!docsDir) {
    return [path.join(__dirname, '../docs/swagger/**/*.js')];
  }

  return [path.join(docsDir, '**/*.js')];
};

const swaggerOptions = {
  definition: swaggerDefinition,
  apis: resolveSwaggerApiPaths(),
};

let cachedSpec = null;

const buildSwaggerSpec = (req) => {
  const spec = swaggerJsdoc(swaggerOptions);

  if (req) {
    const protocol = req.protocol || 'http';
    const host = req.get('host');
    if (host) {
      spec.servers = [
        {
          url: process.env.SWAGGER_SERVER_URL || `${protocol}://${host}`,
          description: 'Current host',
        },
      ];
    }
  }

  return spec;
};

const getSwaggerSpec = (req) => {
  if (!req && cachedSpec) {
    return cachedSpec;
  }

  const spec = buildSwaggerSpec(req);

  if (!req) {
    cachedSpec = spec;
  }

  return spec;
};

module.exports = {
  swaggerDefinition,
  swaggerOptions,
  getSwaggerSpec,
};
