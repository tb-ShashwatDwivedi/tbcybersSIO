const express = require('express');
const router = express.Router();
const logger = require('../utils/logger');
const { HttpsProxyAgent } = require("https-proxy-agent");
const { createProxyMiddleware } = require("http-proxy-middleware");
const https = require('https');
const newRbacRoutes = require('./rbac');
const proxy = require("express-http-proxy");
const licenseRoutes = require('./license');
const authRoutes = require('./auth');
const thirdPartyRoutes = require('./thirdparty');
const auditLogsRoutes = require('./auditlogs');
const auditLogRoutes = require('./auditLog');
const requestContext = require('../utils/requestContext');
const { licenseMiddleware } = require('../middleware/licenseMiddleware');
const { auditMiddleware } = require('../middleware/auditLogMiddleware');
const { verifyToken } = require('../middleware/verifyTokenMiddleware');
const { authMiddleware } = require('../middleware/authMiddleware');
const assetsRoutes = require('./assets');
const { getActiveLicenseByProduct } = require('../services/licenseService');
// Load environment variables directly from .env
require('dotenv').config();

const proxyAgent = new https.Agent({
  rejectUnauthorized: false
});

const auditLogsAuthMiddleware = (req, res, next) => {
  // Keep insert endpoint token-free while preserving auth for read/download APIs.
  if (req.method === 'POST' && (req.path === '/' || req.path === '')) {
    return next();
  }

  return authMiddleware(req, res, next);
};

router.use('/api/auth', auditMiddleware({ serviceName: 'authentication' }), authRoutes);
router.use('/api/auditlogs', authMiddleware, auditMiddleware({ serviceName: 'cybersio-audit-logs' }), auditLogsRoutes);
router.use('/api/auditlog',  auditLogRoutes);
router.use('/api/assets',authMiddleware, auditMiddleware({ serviceName: 'cybersio-assets' }), assetsRoutes);
router.use('/api/v1/license', licenseRoutes);
router.use('/third-party', thirdPartyRoutes);
// router.use('/v1/tbpam', tbpamRoutes);

router.use(
  "/v1/tbpam",
  licenseMiddleware(process.env.TBPAM_PRODUCT_ID),
  createProxyMiddleware({
    target: `${process.env.TBPAM_SERVICE_URL}`.replace('/v1/tbpam', ''),
    changeOrigin: true,
    secure: false, // TBVA likely uses self-signed SSL
    pathRewrite: { "^/v1/tbpam": "/v1/tbpam" },

    onProxyReq: (proxyReq, req, res) => {
      // Capture and forward pam_token header
      const pamToken = req.headers['pam_token'];
      console.log('pamToken', pamToken);
      if (pamToken) {
        proxyReq.setHeader('pam_token', pamToken);
        // Store in request context for any middleware that needs it
        requestContext.run({ pam_token: pamToken }, () => { });
      }
      logger.debug('Proxying TBPAM request', {
        url: req.originalUrl,
        method: req.method,
        hasPamToken: !!pamToken
      });
    },

    onProxyRes: (proxyRes, req, res) => {
      // Preserve the original status code from the microservice
      if (proxyRes.statusCode) {
        res.statusCode = proxyRes.statusCode;
      }
      logger.debug('Proxied response', {
        statusCode: proxyRes.statusCode,
        url: req.originalUrl,
        service: 'TBPAM'
      });
    },
    onError: (err, req, res) => {
      logger.error('Proxy error', {
        error: err.message,
        url: req.originalUrl,
        service: 'TBPAM'
      });
      if (!res.headersSent) {
        res.status(502).json({
          error: 'Bad Gateway',
          code: 'PROXY_ERROR',
          service: 'TBPAM',
          message: 'Service temporarily unavailable'
        });
      }
    }
  })
);
router.use(
  "/connect/api/v1",
  // licenseMiddleware(process.env.TBPAM_PRODUCT_ID),
  createProxyMiddleware({
    target: `${process.env.TBCONNECTOR_SERVICE_URL}`.replace('/connect/api/v1', ''),
    changeOrigin: true,
    secure: false, // TBVA likely uses self-signed SSL
    pathRewrite: { "^/connect/api/v1": "/connect/api/v1" },

    onProxyRes: (proxyRes, req, res) => {
      // Preserve the original status code from the microservice
      if (proxyRes.statusCode) {
        res.statusCode = proxyRes.statusCode;
      }
      logger.debug('Proxied response', {
        statusCode: proxyRes.statusCode,
        url: req.originalUrl,
        service: 'TBCONNECTOR'
      });
    },
    onError: (err, req, res) => {
      logger.error('Proxy error', {
        error: err.message,
        url: req.originalUrl,
        service: 'TBCONNECTOR'
      });
      if (!res.headersSent) {
        res.status(502).json({
          error: 'Bad Gateway',
          code: 'PROXY_ERROR',
          service: 'TBCONNECTOR',
          message: 'Service temporarily unavailable'
        });
      }
    }
  })
);


router.use(
  "/api/v1/rbac",
  createProxyMiddleware({
    target: `${process.env.RBAC_SERVICE_URL}`.replace('/api/v1/rbac', ''),
    changeOrigin: true,
    secure: false, // TBVA likely uses self-signed SSL
    pathRewrite: { "^/api/v1/rbac": "/api/v1/rbac" },

    onProxyRes: (proxyRes, req, res) => {
      // Preserve the original status code from the microservice
      if (proxyRes.statusCode) {
        res.statusCode = proxyRes.statusCode;
      }
      logger.debug('Proxied response', {
        statusCode: proxyRes.statusCode,
        url: req.originalUrl,
        service: 'TBRBAC'
      });
    },
    onError: (err, req, res) => {
      logger.error('Proxy error', {
        error: err.message,
        url: req.originalUrl,
        service: 'TBRBAC'
      });
      if (!res.headersSent) {
        res.status(502).json({
          error: 'Bad Gateway',
          code: 'PROXY_ERROR',
          service: 'TBRBAC',
          message: 'Service temporarily unavailable'
        });
      }
    }
  })
);

router.use(
  "/api/v1",
  licenseMiddleware(process.env.TBVA_PRODUCT_ID),
  createProxyMiddleware({
    target: `${process.env.TBVA_SERVICE_URL}`.replace('/api/v1', ''),
    changeOrigin: true,
    secure: false, // TBVA likely uses self-signed SSL
    pathRewrite: { "^/api/v1": "/api/v1" },
    onProxyRes: (proxyRes, req, res) => {
      // Preserve the original status code from the microservice
      if (proxyRes.statusCode) {
        res.statusCode = proxyRes.statusCode;
      }
      logger.debug('Proxied response', {
        statusCode: proxyRes.statusCode,
        url: req.originalUrl,
        service: 'TBVA'
      });
    },
    onError: (err, req, res) => {
      logger.error('Proxy error', {
        error: err.message,
        url: req.originalUrl,
        service: 'TBVA'
      });
      if (!res.headersSent) {
        res.status(502).json({
          error: 'Bad Gateway',
          code: 'PROXY_ERROR',
          service: 'TBVA',
          message: 'Service temporarily unavailable'
        });
      }
    }
  })
);

router.use(
  "/tbsiem",
  verifyToken,
  licenseMiddleware(process.env.TBSIEM_PRODUCT_ID),
  auditMiddleware({ serviceName: 'tbSIEM' }),
  createProxyMiddleware({
    target: `${process.env.TBSIEM_SERVICE_URL}`,
    changeOrigin: true,
    secure: false, // TBVA likely uses self-signed SSL
    pathRewrite: { "^/tbsiem": "/tbsiem" },
    onProxyRes: (proxyRes, req, res) => {
      // Preserve the original status code from the microservice
      if (proxyRes.statusCode) {
        res.statusCode = proxyRes.statusCode;
      }
      logger.debug('Proxied response', {
        statusCode: proxyRes.statusCode,
        url: req.originalUrl,
        service: 'TBSIEM'
      });
    },
    onError: (err, req, res) => {
      logger.error('Proxy error', {
        error: err.message,
        url: req.originalUrl,
        service: 'TBSIEM'
      });
      if (!res.headersSent) {
        res.status(502).json({
          error: 'Bad Gateway',
          code: 'PROXY_ERROR',
          service: 'TBSIEM',
          message: 'Service temporarily unavailable'
        });
      }
    }
  })
);

router.use(
  "/v1/tbiam",
  licenseMiddleware(process.env.TBIAM_PRODUCT_ID),
  createProxyMiddleware({
    target: `${process.env.TBIAM_SERVICE_URL}`,
    changeOrigin: true,
    secure: false, // TBVA likely uses self-signed SSL
    pathRewrite: { "^/v1/tbiam": "/v1/tbiam" },
    onProxyRes: (proxyRes, req, res) => {
      // Preserve the original status code from the microservice
      if (proxyRes.statusCode) {
        res.statusCode = proxyRes.statusCode;
      }
      logger.debug('Proxied response', {
        statusCode: proxyRes.statusCode,
        url: req.originalUrl,
        service: 'TBIAM'
      });
    },
    onError: (err, req, res) => {
      logger.error('Proxy error', {
        error: err.message,
        url: req.originalUrl,
        service: 'TBIAM'
      });
      if (!res.headersSent) {
        res.status(502).json({
          error: 'Bad Gateway',
          code: 'PROXY_ERROR',
          service: 'TBIAM',
          message: 'Service temporarily unavailable'
        });
      }
    }
  })
);
router.use(
  "/syslog",
  verifyToken,
  licenseMiddleware(process.env.TBSYSLOG_PRODUCT_ID),
  auditMiddleware({ serviceName: 'tbsyslog' }),
  createProxyMiddleware({
    target: `${process.env.SYSLOG_SERVICE_URL}`,
    changeOrigin: true,
    secure: false, // TBVA likely uses self-signed SSL
    pathRewrite: { "^/syslog": "/syslog" },
    onProxyRes: (proxyRes, req, res) => {
      // Preserve the original status code from the microservice
      if (proxyRes.statusCode) {
        res.statusCode = proxyRes.statusCode;
      }
      logger.debug('Proxied response', {
        statusCode: proxyRes.statusCode,
        url: req.originalUrl,
        service: 'SYSLOG'
      });
    },
    onError: (err, req, res) => {
      logger.error('Proxy error', {
        error: err.message,
        url: req.originalUrl,
        service: 'SYSLOG'
      });
      if (!res.headersSent) {
        res.status(502).json({
          error: 'Bad Gateway',
          code: 'PROXY_ERROR',
          service: 'SYSLOG',
          message: 'Service temporarily unavailable'
        });
      }
    }
  })
);
router.use(
  "/tbsoar",
  licenseMiddleware(process.env.TBSOAR_PRODUCT_ID),
  createProxyMiddleware({
    target: `${process.env.TBSOAR_SERVICE_URL}`,
    changeOrigin: true,
    secure: false, // TBVA likely uses self-signed SSL
    pathRewrite: { "^/tbsoar": "/tbsoar" },
    onProxyRes: (proxyRes, req, res) => {
      // Preserve the original status code from the microservice
      if (proxyRes.statusCode) {
        res.statusCode = proxyRes.statusCode;
      }
      logger.debug('Proxied response', {
        statusCode: proxyRes.statusCode,
        url: req.originalUrl,
        service: 'TBSOAR'
      });
    },
    onError: (err, req, res) => {
      logger.error('Proxy error', {
        error: err.message,
        url: req.originalUrl,
        service: 'TBSOAR'
      });
      if (!res.headersSent) {
        res.status(502).json({
          error: 'Bad Gateway',
          code: 'PROXY_ERROR',
          service: 'TBSOAR',
          message: 'Service temporarily unavailable'
        });
      }
    }
  })
);
router.use(
  "/tbueba",
  licenseMiddleware(process.env.TBUEBA_PRODUCT_ID),
  createProxyMiddleware({
    target: `${process.env.TBUEBA_SERVICE_URL}`,
    changeOrigin: true,
    secure: false, // TBVA likely uses self-signed SSL
    pathRewrite: { "^/tbueba": "/tbueba" },
    onProxyRes: (proxyRes, req, res) => {
      // Preserve the original status code from the microservice
      if (proxyRes.statusCode) {
        res.statusCode = proxyRes.statusCode;
      }
      logger.debug('Proxied response', {
        statusCode: proxyRes.statusCode,
        url: req.originalUrl,
        service: 'TBUEBA'
      });
    },
    onError: (err, req, res) => {
      logger.error('Proxy error', {
        error: err.message,
        url: req.originalUrl,
        service: 'TBUEBA'
      });
      if (!res.headersSent) {
        res.status(502).json({
          error: 'Bad Gateway',
          code: 'PROXY_ERROR',
          service: 'TBUEBA',
          message: 'Service temporarily unavailable'
        });
      }
    }
  })
);

router.use(
  "/v1/tbnac",
  licenseMiddleware(process.env.TBNAC_PRODUCT_ID),
  createProxyMiddleware({
    target: process.env.TBNAC_SERVICE_URL || "https://192.168.0.81:9005",
    changeOrigin: true,
    secure: false,
    agent: proxyAgent,
    pathRewrite: { "^/v1/tbnac": "/v1/tbnac" },
    onProxyRes: (proxyRes, req, res) => {
      // Preserve the original status code from the microservice
      if (proxyRes.statusCode) {
        res.statusCode = proxyRes.statusCode;
      }
      logger.debug('Proxied response', {
        statusCode: proxyRes.statusCode,
        url: req.originalUrl,
        service: 'TBNAC'
      });
    },
    onError: (err, req, res) => {
      logger.error('Proxy error', {
        error: err.message,
        url: req.originalUrl,
        service: 'TBNAC'
      });
      if (!res.headersSent) {
        res.status(502).json({
          error: 'Bad Gateway',
          code: 'PROXY_ERROR',
          service: 'TBNAC',
          message: 'Service temporarily unavailable'
        });
      }
    }
  })
);

router.use(
  "/mcp",
  createProxyMiddleware({
    target: process.env.TBCHATBOT_SERVICE_URL,
    changeOrigin: true,
    secure: false,
    agent: proxyAgent,
    pathRewrite: { "^/chatbot": "/chatbot" },
    onProxyRes: (proxyRes, req, res) => {
      // Preserve the original status code from the microservice
      if (proxyRes.statusCode) {
        res.statusCode = proxyRes.statusCode;
      }
      logger.debug('Proxied response', {
        statusCode: proxyRes.statusCode,
        url: req.originalUrl,
        service: 'TBNAC'
      });
    },
    onError: (err, req, res) => {
      logger.error('Proxy error', {
        error: err.message,
        url: req.originalUrl,
        service: 'CHATBOT'
      });
      if (!res.headersSent) {
        res.status(502).json({
          error: 'Bad Gateway',
          code: 'PROXY_ERROR',
          service: 'CHATBOT',
          message: 'Service temporarily unavailable'
        });
      }
    }
  })
);
router.use(
  "/v1/tbpatch",
  licenseMiddleware(process.env.TBPATCH_PRODUCT_ID),
  createProxyMiddleware({
    target: process.env.TBPATCH_SERVICE_URL,
    changeOrigin: true,
    secure: false,
    agent: proxyAgent,
    pathRewrite: { "^/v1/tbva": "/v1/tbva" },
    onProxyRes: (proxyRes, req, res) => {
      // Preserve the original status code from the microservice
      if (proxyRes.statusCode) {
        res.statusCode = proxyRes.statusCode;
      }
      logger.debug('Proxied response', {
        statusCode: proxyRes.statusCode,
        url: req.originalUrl,
        service: 'TBPATCH'
      });
    },
    onError: (err, req, res) => {
      logger.error('Proxy error', {
        error: err.message,
        url: req.originalUrl,
        service: 'TBPATCH'
      });
      if (!res.headersSent) {
        res.status(502).json({
          error: 'Bad Gateway',
          code: 'PROXY_ERROR',
          service: 'TBPATCH',
          message: 'Service temporarily unavailable'
        });
      }
    }
  })
);






const { asyncHandler } = require('../middleware/errorHandler');
const { getProxyStats } = require('../middleware/proxy');




// const rbacRoutes = require('./rbac_temp');
// const tbsiemRoutes = require('./tbsiem');
// const syslogRoutes = require('./syslog');
// const tbiamRoutes = require('./tbiam');
// const tbuebaRoutes = require('./tbueba');
// const tbvaRoutes = require('./tbva');
// at the top, with other requires

// after other router.use(...) calls

// RBAC routes (integrated directly)
// router.use('/api/v1', rbacRoutes);

// new RBAC routes (integrated directly)
// router.use('/api/v1', newRbacRoutes);

// Auth routes (integrated directly)

// TBPAM routes (integrated directly)

// License routes (integrated directly)

// TBSIEM routes (integrated directly)
// router.use('/tbsiem', tbsiemRoutes);


// Syslog routes (integrated directly)
// router.use('/syslog', syslogRoutes);

// TBIAM routes (integrated directly)
// router.use('/v1/tbiam', tbiamRoutes);

// TBUEBA routes (integrated directly)
// router.use('/tbueba', tbuebaRoutes);

// TBVA routes (integrated directly)
// router.use('/api/v1', tbvaRoutes);


/**
 * Gateway Health Check
 */
router.get('/health', asyncHandler(async (req, res) => {
  const serviceStats = await getProxyStats();

  const gatewayName = process.env.GATEWAY_NAME || 'cybersio-api-gateway';
  const gatewayVersion = process.env.GATEWAY_VERSION || '1.0.0';
  const nodeEnv = process.env.NODE_ENV || 'development';

  const healthData = {
    service: gatewayName,
    version: gatewayVersion,
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: nodeEnv,
    checks: {
      memory: {
        used: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        total: Math.round(process.memoryUsage().heapTotal / 1024 / 1020),
        unit: 'MB'
      },
      services: serviceStats.serviceStats
    }
  };

  // Check if any critical services are down
  const criticalServices = ['rbac', 'tbsiem', 'tbpam', 'tbiam', 'tbueba', 'tbva'];
  const unhealthyServices = criticalServices.filter(service =>
    !serviceStats.serviceStats.services[service]?.healthy
  );

  if (unhealthyServices.length > 0) {
    healthData.status = 'DEGRADED';
    healthData.unhealthyServices = unhealthyServices;
    return res.status(503).json(healthData);
  }

  res.status(200).json(healthData);
}));

/**
 * Clear Service Cache
 */
router.post('/cache/clear', asyncHandler(async (req, res) => {
  const { service } = req.body;

  const { clearHealthCache } = require('../services/ServiceDiscovery');

  if (service) {
    clearHealthCache(service);
    logger.info('Health cache cleared for service', { service });
  } else {
    clearHealthCache();
    logger.info('All health caches cleared');
  }

  res.json({
    message: 'Cache cleared successfully',
    service: service || 'all'
  });
}));

/**
 * Get Circuit Breaker Status
 */
router.get('/circuit-breakers', asyncHandler(async (req, res) => {
  const { getCircuitBreakerStatus } = require('../services/ServiceDiscovery');
  const circuitBreakerStatus = getCircuitBreakerStatus();

  res.json({
    circuitBreakers: circuitBreakerStatus,
    timestamp: new Date().toISOString()
  });
}));

/**
 * Get License Status / Enforce Limits
 */
router.get('/getLicenseInfo', asyncHandler(async (req, res) => {
  const productId = process.env.TBSIEM_PRODUCT_ID;

  if (!productId) {
    const err = new Error('productId is required');
    err.status = 400;
    throw err;
  }

  const lic = await getActiveLicenseByProduct(productId);

  if (!lic) {
    const err = new Error('No active license for product');
    err.status = 402;
    throw err;
  }
  console.log("-----------------lic--------------------", lic);
  // If everything is OK
  res.json({
    success: true,
    eps: lic.eps_value,
    license_key: lic.license_key,
    storage_GB: lic.storage_value,
    created_at: lic.created_at,
    updated_at: lic.updated_at,
    timestamp: new Date().toISOString()
  });
}));

router.get('/getLicenseSyslogInfo', asyncHandler(async (req, res) => {
  const productId = process.env.TBSYSLOG_PRODUCT_ID;

  if (!productId) {
    const err = new Error('productId is required');
    err.status = 400;
    throw err;
  }

  const lic = await getActiveLicenseByProduct(productId);

  if (!lic) {
    const err = new Error('No active license for product');
    err.status = 402;
    throw err;
  }
  console.log("-----------------lic--------------------", lic);
  // If everything is OK
  res.json({
    success: true,
    eps: lic.eps_value,
    license_key: lic.license_key,
    storage_GB: lic.storage_value,
    created_at: lic.created_at,
    updated_at: lic.updated_at,
    timestamp: new Date().toISOString()
  });
}));



module.exports = router;
