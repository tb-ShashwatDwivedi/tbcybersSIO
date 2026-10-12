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
      'AI-SOC OpenSearch analytics microservice (legacy `/ai-soc`, dashboard `/ai-soc/v2`, KPI/drilldown APIs `/ai-soc/v3`).',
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
    { name: 'AI-SOC v2', description: 'CyberSIO dashboard API (alerts, KPIs)' },
    { name: 'AI-SOC v2 — Ingest', description: 'Live ingest status and logs' },
    { name: 'AI-SOC v2 — Dashboard', description: 'Summary, KPIs, panels, security KPI cards' },
    { name: 'AI-SOC v2 — Alerts', description: 'Alerts and incidents' },
    { name: 'AI-SOC v2 — Entities', description: 'Host, user, IP context' },
    { name: 'AI-SOC v2 — Baselines & peers', description: 'Baselines and peer groups' },
    { name: 'AI-SOC v3 — Alerts', description: 'Model-based detections and investigation' },
    { name: 'AI-SOC v3 — Dashboard', description: 'Detection summary, security alert trend' },
    { name: 'AI-SOC v3 — Entity risk', description: 'Risky entities count, drilldown, profile' },
    { name: 'AI-SOC v3 — MITRE', description: 'MITRE techniques and tactics' },
    { name: 'AI-SOC v3 — Security KPIs', description: 'Unusual users, rare events, brute force, privilege escalation' },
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
      DateFromRequired: {
        name: 'date_from',
        in: 'query',
        required: true,
        schema: { type: 'string', format: 'date-time' },
        description:
          'Required inclusive start of the `@timestamp` range (ISO 8601). `timeRange` / `range` are not used.',
        example: '2026-07-01T00:00:00.000Z',
      },
      DateToRequired: {
        name: 'date_to',
        in: 'query',
        required: true,
        schema: { type: 'string', format: 'date-time' },
        description:
          'Required inclusive end of the `@timestamp` range (ISO 8601). `timeRange` / `range` are not used.',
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
      PageV3: {
        name: 'page',
        in: 'query',
        required: false,
        schema: { type: 'integer', minimum: 0, default: 0 },
        description: '0-based page index (v3 drilldowns)',
        example: 0,
      },
      LimitV3: {
        name: 'limit',
        in: 'query',
        required: false,
        schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
        description: 'Page size for v3 drilldowns (max 100)',
        example: 50,
      },
      SeverityV3: {
        name: 'severity',
        in: 'query',
        required: false,
        schema: {
          type: 'string',
          enum: ['critical', 'high', 'medium', 'low', 'informational'],
        },
        description: 'Stored detection severity (`informational` matches `info` in index)',
      },
      EntityTypeV3: {
        name: 'entity_type',
        in: 'query',
        required: false,
        schema: {
          type: 'string',
          enum: ['user', 'host', 'ip', 'source_ip', 'destination_ip'],
          default: 'user',
        },
        description:
          'Entity type filter. Risky roster: `user`, `host`, or `ip` (expands to source_ip, destination_ip, ip, host_ip). Detections drilldown: same plus explicit IP entity types.',
      },
      EntityValueV3: {
        name: 'entity_value',
        in: 'query',
        required: false,
        schema: { type: 'string' },
        description: 'Filter detections or load entity profile for this value',
      },
      DetectorNameV3: {
        name: 'detector_name',
        in: 'query',
        required: false,
        schema: { type: 'string' },
      },
      MitreV3: {
        name: 'mitre',
        in: 'query',
        required: false,
        schema: { type: 'string' },
        description: 'MITRE tactic slug for tactic drilldown',
      },
      MitreTechniquesV3: {
        name: 'mitre_techniques',
        in: 'query',
        required: false,
        schema: { type: 'string' },
        description: 'Comma-separated technique IDs (e.g. T1059,T1078)',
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
          message: { type: 'string', example: 'OK' },
          data: { type: 'object', additionalProperties: true },
          errors: { type: 'array', items: { type: 'string' }, nullable: true },
          pagination: { $ref: '#/components/schemas/PaginationMeta' },
        },
      },
      V3CountData: {
        type: 'integer',
        description: 'OpenSearch document count',
        example: 1859,
      },
      V3CountEnvelope: {
        type: 'object',
        required: ['success', 'message', 'data'],
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string', example: 'Model based active alert fetched successfully' },
          data: { $ref: '#/components/schemas/V3CountData' },
        },
      },
      V3PaginationMeta: {
        type: 'object',
        description: 'v3 drilldown pagination (0-based `page`)',
        properties: {
          page: { type: 'integer', minimum: 0, example: 0 },
          limit: { type: 'integer', example: 50 },
          total: { type: 'integer', example: 120 },
          totalPages: { type: 'integer', example: 3 },
          hasSearch: { type: 'boolean', example: false },
          searchQuery: { type: 'string', example: '' },
          pageStart: { type: 'integer', example: 0 },
          pageEnd: { type: 'integer', example: 50 },
        },
      },
      V3DetectionAlert: {
        type: 'object',
        description: 'Mapped detection row (`mapDetectionHitToAlert`)',
        properties: {
          id: { type: 'string' },
          time: { type: 'string', format: 'date-time' },
          module: { type: 'string' },
          category: { type: 'string' },
          detector_name: { type: 'string' },
          entity_type: { type: 'string' },
          entity_value: { type: 'string' },
          severity: { type: 'string' },
          score: { type: 'number' },
          confidence_score: { type: 'number' },
          title: { type: 'string' },
          summary: { type: 'string' },
          howFired: { type: 'string' },
          self_baseline_consistent: { type: 'boolean' },
          risk_applied: { type: 'boolean' },
          verdict: { type: 'string', nullable: true },
          reviewed: { type: 'boolean' },
          kpiMatch: { type: 'boolean' },
        },
      },
      V3EntityRiskRow: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          entity_value: { type: 'string' },
          entity_type: { type: 'string' },
          score: { type: 'number' },
          risk_score: { type: 'number' },
          level: { type: 'string' },
          risk_level: { type: 'string' },
          detections: { type: 'integer' },
          detection_count: { type: 'integer' },
          modules: { type: 'array', items: { type: 'string' } },
          detectors_triggered: { type: 'array', items: { type: 'string' } },
          last_seen: { type: 'string', format: 'date-time' },
          timestamp: { type: 'string', format: 'date-time' },
        },
      },
      V3DrilldownAlertsEnvelope: {
        type: 'object',
        required: ['success', 'message', 'data', 'pagination'],
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string' },
          data: { type: 'array', items: { $ref: '#/components/schemas/V3DetectionAlert' } },
          pagination: { $ref: '#/components/schemas/V3PaginationMeta' },
        },
      },
      V3DrilldownEntityRiskEnvelope: {
        type: 'object',
        required: ['success', 'message', 'data', 'pagination'],
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string' },
          data: { type: 'array', items: { $ref: '#/components/schemas/V3EntityRiskRow' } },
          pagination: { $ref: '#/components/schemas/V3PaginationMeta' },
        },
      },
      DetectionSummaryV3: {
        type: 'object',
        properties: {
          totalAlerts: { type: 'integer' },
          highConfidenceAlerts: { type: 'integer' },
          highConfidenceRate: { type: 'number', example: 96.1 },
          highSevShare: { type: 'number', example: 1.1 },
          confidenceThreshold: { type: 'integer', example: 50 },
          accuracyLabel: { type: 'string', example: 'High Quality' },
          severityBreakdown: {
            type: 'object',
            properties: {
              critical: { type: 'integer' },
              high: { type: 'integer' },
              medium: { type: 'integer' },
              low: { type: 'integer' },
              informational: { type: 'integer' },
            },
          },
        },
      },
      MitreCountV3: {
        type: 'object',
        properties: {
          taggedAlerts: { type: 'integer', description: 'Detections with MITRE tags in window' },
          distinctTechniques: { type: 'integer' },
          distinctTactics: { type: 'integer' },
        },
      },
      SecurityAlertTrendV3: {
        type: 'object',
        properties: {
          totalEvents: { type: 'integer' },
          events: { type: 'array', items: { type: 'integer' } },
          eventsChart: {
            type: 'array',
            items: {
              type: 'object',
              properties: { t: { type: 'integer' }, count: { type: 'integer' } },
            },
          },
          alertsTrendPercent: { type: 'number' },
          interval: { type: 'string', enum: ['1h', '1d'] },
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
        description: 'Validation error',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/V2Envelope' },
          },
        },
      },
      V3Ok: {
        description:
          'v3 JSON envelope. `data` shape depends on route — prefer V3CountOk / V3Drilldown* / typed dashboard responses when listed.',
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                success: { type: 'boolean', example: true },
                message: { type: 'string' },
                data: {},
                errors: { type: 'array', items: { type: 'string' }, nullable: true },
                pagination: { $ref: '#/components/schemas/V3PaginationMeta' },
              },
            },
          },
        },
      },
      V3BadRequest: {
        description: 'Missing or invalid query parameters',
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                success: { type: 'boolean', example: false },
                error: { type: 'string', example: 'date_from and date_to are required (timeRange is not used)' },
              },
            },
          },
        },
      },
      V3CountOk: {
        description: 'Count endpoints — `data` is a non-negative integer',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/V3CountEnvelope' },
            example: {
              success: true,
              message: 'Model based active alert fetched successfully',
              data: 0,
            },
          },
        },
      },
      V3DrilldownAlertsOk: {
        description: 'Paginated detection drilldown — `data` is an array of alerts',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/V3DrilldownAlertsEnvelope' },
          },
        },
      },
      V3DrilldownEntityRiskOk: {
        description: 'Paginated entity-risk roster — `data` is an array of entity rows',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/V3DrilldownEntityRiskEnvelope' },
          },
        },
      },
      V3DetectionSummaryOk: {
        description: 'Detection confidence / summary object in `data`',
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                success: { type: 'boolean', example: true },
                message: { type: 'string' },
                data: { $ref: '#/components/schemas/DetectionSummaryV3' },
              },
            },
          },
        },
      },
      V3MitreCountOk: {
        description: 'MITRE count KPI — `data` is `{ taggedAlerts, distinctTechniques | distinctTactics }`',
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                success: { type: 'boolean', example: true },
                message: { type: 'string' },
                data: { $ref: '#/components/schemas/MitreCountV3' },
              },
            },
          },
        },
      },
      V3SecurityTrendOk: {
        description: 'Security alert trend histogram in `data`',
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                success: { type: 'boolean', example: true },
                message: { type: 'string' },
                data: { $ref: '#/components/schemas/SecurityAlertTrendV3' },
              },
            },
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
