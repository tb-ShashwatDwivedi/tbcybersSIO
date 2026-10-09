const path = require('path');
const fs = require('fs');
const swaggerJsdoc = require('swagger-jsdoc');

const serviceName = process.env.SERVICE_NAME || 'ai-soc-service';
const serviceVersion = process.env.SERVICE_VERSION || '1.0.0';
const defaultPort = process.env.PORT || 9010;

const swaggerDefinition = {
  openapi: '3.0.3',
  info: {
    title: `${serviceName} API`,
    version: serviceVersion,
    description:
      'AI-SOC OpenSearch analytics microservice (legacy `/ai-soc` + ng-siem-style dashboard `/ai-soc/v2`). ' +
      'v2 alert review persists to `tbsiem-analyst-reviews-v8` via OpenSearch (same as ng-siem).',
  },
  servers: [
    {
      url: process.env.SWAGGER_SERVER_URL || `http://localhost:${defaultPort}`,
      description: 'AI-SOC service',
    },
  ],
  tags: [
    { name: 'Health', description: 'Service health checks' },
    { name: 'Rarity', description: 'Rarity score and rare-entity analytics' },
    { name: 'Baselines', description: 'Host, IP, and process baseline analytics' },
    { name: 'Anomalies', description: 'Anomaly detection metrics and top entities' },
    { name: 'Risk', description: 'Risk distribution and top-risk entities' },
    { name: 'Detectors', description: 'Detector performance, coverage, and efficiency' },
    { name: 'Auth Analytics', description: 'Login attempt analytics' },
    { name: 'AI-SOC v2', description: 'CyberSIO dashboard API (alerts, KPIs, reviews)' },
    { name: 'AI-SOC v2 — Ingest', description: 'Live ingest status and logs' },
    { name: 'AI-SOC v2 — Dashboard', description: 'Summary, KPIs, panels, security KPI cards' },
    { name: 'AI-SOC v2 — Alerts', description: 'Alerts, incidents, analyst review' },
    { name: 'AI-SOC v2 — Entities', description: 'Host, user, IP context' },
    { name: 'AI-SOC v2 — Baselines & peers', description: 'Baselines and peer groups' },
  ],
  components: {
    parameters: {
      DateFrom: {
        name: 'date_from',
        in: 'query',
        required: false,
        schema: { type: 'string', format: 'date-time' },
        description: 'Inclusive start of the `@timestamp` range filter (ISO 8601)',
        example: '2026-07-01T00:00:00.000Z',
      },
      DateTo: {
        name: 'date_to',
        in: 'query',
        required: false,
        schema: { type: 'string', format: 'date-time' },
        description: 'Inclusive end of the `@timestamp` range filter (ISO 8601)',
        example: '2026-07-15T23:59:59.999Z',
      },
      Page: {
        name: 'page',
        in: 'query',
        required: false,
        schema: { type: 'integer', minimum: 1, default: 1 },
        description: '1-based page number for list endpoints',
        example: 1,
      },
      Limit: {
        name: 'limit',
        in: 'query',
        required: false,
        schema: { type: 'integer', minimum: 1, maximum: 100, default: 15 },
        description: 'Page size for list endpoints (max 100)',
        example: 15,
      },
      TimeRange: {
        name: 'timeRange',
        in: 'query',
        required: false,
        schema: { type: 'string', enum: ['24h', '7d', '30d'], default: '24h' },
        description: 'Preset window. Ignored for filtering when `date_from` and `date_to` are set; those exact bounds are used instead.',
      },
      Range: {
        name: 'range',
        in: 'query',
        required: false,
        schema: { type: 'string', enum: ['24h', '7d', '30d'], default: '24h' },
        description: 'Alias of `timeRange`. Prefer `timeRange` with `date_from` and `date_to`.',
      },
      Fresh: {
        name: 'fresh',
        in: 'query',
        required: false,
        schema: { type: 'string', enum: ['0', '1'], default: '0' },
        description: 'Set to `1` to bypass short-lived server cache',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string' },
          error: {},
        },
      },
      PaginationMeta: {
        type: 'object',
        properties: {
          page: { type: 'integer', example: 1 },
          limit: { type: 'integer', example: 15 },
          total: { type: 'integer', example: 120 },
          totalPages: { type: 'integer', example: 8 },
        },
      },
      SuccessResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          data: {
            description: 'OpenSearch search response body (hits, aggregations, etc.)',
            type: 'object',
            additionalProperties: true,
          },
        },
      },
      PaginatedSuccessResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          data: {
            description: 'OpenSearch search response body for the current page',
            type: 'object',
            additionalProperties: true,
          },
          pagination: { $ref: '#/components/schemas/PaginationMeta' },
        },
      },
      HealthResponse: {
        type: 'object',
        properties: {
          status: { type: 'string', example: 'healthy' },
          message: { type: 'string', example: 'AI-SOC is running' },
        },
      },
      V2Envelope: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string', example: 'Review saved' },
          data: { type: 'object', additionalProperties: true },
          errors: { type: 'array', items: { type: 'string' }, nullable: true },
          pagination: { $ref: '#/components/schemas/PaginationMeta' },
        },
      },
      ReviewSubmitBody: {
        type: 'object',
        required: ['verdict'],
        properties: {
          verdict: {
            type: 'string',
            enum: ['tp', 'fp', 'benign', 'expected', 'suspicious'],
            description: 'Analyst verdict (ng-siem codes)',
            example: 'tp',
          },
          note: { type: 'string', maxLength: 4000, example: 'Confirmed malicious activity' },
          suppress: {
            type: 'boolean',
            description: 'On FP/benign/expected, create entity+detector suppression (default true for those verdicts)',
          },
          incident_id: { type: 'string', description: 'Optional incident to close/update after review' },
        },
      },
      ReviewSubmitData: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          dampensRisk: { type: 'boolean' },
          suppressTtlSec: { type: 'integer', example: 3600 },
          review: { type: 'object', additionalProperties: true },
          incidentClosed: { type: 'object', nullable: true, additionalProperties: true },
        },
      },
    },
    responses: {
      Success: {
        description: 'Successful analytics response',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/SuccessResponse' },
          },
        },
      },
      PaginatedSuccess: {
        description: 'Successful paginated analytics response',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/PaginatedSuccessResponse' },
          },
        },
      },
      ServerError: {
        description: 'Internal server error',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ErrorResponse' },
          },
        },
      },
      V2Ok: {
        description: 'v2 success envelope',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/V2Envelope' },
          },
        },
      },
      V2BadRequest: {
        description: 'Validation error (e.g. invalid verdict)',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/V2Envelope' },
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
