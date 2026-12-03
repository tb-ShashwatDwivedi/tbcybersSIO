const axios = require('axios');
const https = require('https');
const { query } = require('../database/db');
const { ensureWithinLimit, ensureWithinLimitSIEM } = require('../services/licenseService');
const { getUserTypeFromRoles } = require('../services/platformLicenseRoleValidation');
const jwt = require('jsonwebtoken');
const { getAccessTokenFromReq } = require('../utils/authCookies');
const licenseIntegration = require('../services/licenseIntegration');
const logger = require('../utils/logger');
function enforceLicense(options = {}) {
  const { type, assetKind } = options;
  // console.log("-----------------enforceLicense middleware1--------------------",options , process.env.TBIAM_PRODUCT_ID);
  return async (req, res, next) => {
    try {
      await ensureWithinLimit(req, { type, assetKind });
      next();
    } catch (e) {
      const status = e.status || 403;
      return res.status(status).json({
        error: e.code || 'LICENSE_ENFORCEMENT_FAILED1',
        message: e.message,
        details: e.details ||"no details"
      });
    }
  };
}

function enforceLicenseSIEM(options = {}) {
  const { type, assetKind } = options;
  // console.log("-----------------enforceLicense middleware1--------------------",options , process.env.TBIAM_PRODUCT_ID);
  return async (req, res, next) => {
    try {
      await ensureWithinLimitSIEM(req, { type, assetKind });
      next();
    } catch (e) {
      const status = e.status || 403;
      return res.status(status).json({
        error: e.code || 'LICENSE_ENFORCEMENT_FAILED2',
        message: e.message,
        details: e.details ||"no details siem"
      });
    }
  };
}

// function licenseMiddleware(requiredProductId = null) {
//   return async (req, res, next) => {
//     try {
//       // =============================
//       // 1. Check Authorization Header
//       // =============================
//       const authHeader = req.headers.authorization;

//       if (!authHeader || !authHeader.startsWith("Bearer ")) {
//         return res.status(401).json({
//           message: "Authorization token missing"
//         });
//       }

//       const token = authHeader.split(" ")[1];
//       // =============================
//       // 2. Verify Token
//       // =============================
//       const decoded = jwt.verify(
//         token,
//         process.env.JWT_SECRET || "supersecretkey"
//       );

//       let userId = decoded?.admin_id ;
//       if(!userId){
//         userId = decoded?.user_id;
//       }
//       if (!userId) {
//         return res.status(401).json({
//           message: "Invalid token payload"
//         });
//       }
//       if (!requiredProductId) {
//         return res.status(500).json({
//           message: "Product context missing for license check"
//         });
//       }

//       // =============================
//       // 3. Check Active Product License
//       // =============================
//       const licenseResult = await query(
//         `SELECT *
//          FROM product_licenses
//          WHERE product_id = $1
//            AND status IN ('active', 'validated')
//            AND start_date <= NOW()
//            AND grace_end_date >= NOW()
//          ORDER BY updated_at DESC
//          LIMIT 1`,
//         [requiredProductId]
//       );

//       const activeProductLicense = licenseResult.rows[0];
//       if (!activeProductLicense) {
//         return res.status(403).json({
//           message: "Product license expired or inactive"
//         });
//       }

//       // =============================
//       // 5. Attach License to Request
//       // =============================
//       req.license = activeProductLicense;
//       req.licenseUserId = userId;

//       next();

//     } catch (error) {
//       console.error("License middleware error:", error);

//       if (error.name === "TokenExpiredError") {
//         return res.status(401).json({
//           message: "Token expired"
//         });
//       }

//       if (error.name === "JsonWebTokenError") {
//         return res.status(401).json({
//           message: "Invalid token"
//         });
//       }

//       return res.status(500).json({
//         message: "Internal server error"
//       });
//     }
//   };
// }


function authV2Base() {
  const raw = process.env.TBAUTH_SERVICE_URL || '["https://192.168.0.19:9010"]';
  try {
    const parsed = JSON.parse(raw);
    const first = Array.isArray(parsed) ? parsed[0] : parsed;
    return String(first || 'https://192.168.0.19:9010').replace(/\/$/, '');
  } catch {
    return String(raw).replace(/[\[\]'"]/g, '').split(',')[0].trim().replace(/\/$/, '');
  }
}

const authV2Agent = new https.Agent({ rejectUnauthorized: false });

function readCallerToken(req) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    if (token) return token;
  }
  return getAccessTokenFromReq(req);
}

/**
 * Legacy gateway logins (USE_LEGACY_RBAC) carry session_id and are not auth-v2
 * sessions. Forwarding that cookie to /v2/api/licenses/check returns 401
 * "Session is not active" on every product proxy.
 */
function decodeLegacyGatewayToken(token) {
  if (!token) return null;
  const secret = process.env.JWT_SECRET || 'supersecretkey';
  let decoded;
  try {
    decoded = jwt.verify(token, secret);
  } catch (err) {
    if (err.name !== 'TokenExpiredError') return null;
    try {
      decoded = jwt.verify(token, secret, { ignoreExpiration: true });
    } catch {
      return null;
    }
  }
  if (!decoded || decoded.bypass || !decoded.session_id) return null;
  return decoded;
}

async function loadLegacyProductLicense(productId) {
  const licenseResult = await query(
    `SELECT *
     FROM product_licenses
     WHERE product_id = $1
       AND status IN ('active', 'validated')
       AND start_date <= NOW()
       AND grace_end_date >= NOW()
     ORDER BY updated_at DESC
     LIMIT 1`,
    [productId]
  );
  return licenseResult.rows[0] || null;
}

/** Product access is decided by auth-v2 for the caller's tenant. */
async function checkAuthV2ProductLicense(req, productId) {
  const headers = {};
  if (req.headers.authorization) headers.Authorization = req.headers.authorization;
  if (req.headers.cookie) headers.Cookie = req.headers.cookie;
  const response = await axios.get(`${authV2Base()}/v2/api/licenses/check`, {
    params: { productId },
    headers,
    httpsAgent: authV2Agent,
    timeout: 10000,
    validateStatus: () => true,
  });
  return response;
}

const licenseMiddleware = (requiredProductId) => {
  return async (req, res, next) => {
    try {
      if (!requiredProductId) {
        return res.status(500).json({
          message: "Product ID is required"
        });
      }

      const legacyToken = decodeLegacyGatewayToken(readCallerToken(req));
      if (legacyToken) {
        const activeProductLicense = await loadLegacyProductLicense(requiredProductId);
        if (!activeProductLicense) {
          return res.status(403).json({
            message: "Product license expired or inactive",
            code: "PRODUCT_LICENSE_INACTIVE",
          });
        }
        req.license = activeProductLicense;
        req.licenseUserId = legacyToken.admin_id || legacyToken.user_id;
        return next();
      }

      const response = await checkAuthV2ProductLicense(req, requiredProductId);
      const body = response.data?.data ?? response.data;
      if (response.status === 200 && body?.allowed && body.license) {
        req.license = body.license;
        return next();
      }

      const status = response.status === 401 ? 401 : response.status === 403 ? 403 : 503;
      return res.status(status).json({
        message: response.data?.message || 'No active license for this product',
        code: response.data?.code || 'LICENSE_CHECK_FAILED',
      });
    } catch (error) {
      console.error("License middleware error:", error);
      return res.status(503).json({
        message: "License service unavailable"
      });
    }
  };
};


function enforcePlatformProductLicense(options = {}) {
  const { type } = options;

  return async (req, res, next) => {
    try {
      // const platformProductId = process.env.PLATFORM_PRODUCT_ID;
      // if (!platformProductId) {
      //   return res.status(500).json({
      //     error: 'PLATFORM_PRODUCT_ID is not configured',
      //     code: 'PLATFORM_PRODUCT_ID_MISSING'
      //   });
      // }

      // Bootstrap rule: when no users exist, only superAdmin can be created.
      const usersCountResult = await query(
        `SELECT COUNT(*)::int AS c FROM users WHERE is_deleted = false`
      );
      const usersCount = usersCountResult.rows[0]?.c || 0;
console.log("usersCount:::::::::", usersCount);
      if (type === 'user' && usersCount === 0) {
        const roles = Array.isArray(req.body?.roles) ? req.body.roles : [];
        const hasSuperAdmin = roles.some((role) => String(role).toLowerCase() === 'super_admin');

        if (!hasSuperAdmin) {
          return res.status(400).json({
            error: 'First user must be superAdmin',
            code: 'FIRST_USER_MUST_BE_SUPERADMIN'
          });
        }

        req.platformBootstrap = true;
        return next();
      }

      // Enforce platform license for user creation after bootstrap.
      const licenseResult = await query(
        `SELECT *
         FROM platform_license
         WHERE status IN ('active', 'validated')
           AND start_date <= NOW()
           AND grace_end_date >= NOW()
         ORDER BY updated_at DESC
         LIMIT 1`
      );
console.log("licenseResult:::::::::", licenseResult.rows);
      const platformLicense = licenseResult.rows[0];
      if (!platformLicense) {
        return res.status(403).json({
          message: 'No active platform license found',
          code: 'PLATFORM_LICENSE_NOT_ACTIVE'
        });
      }

      if (type === 'user') {
        const roles = Array.isArray(req.body?.roles) ? req.body.roles : [];
        const { isAdmin } = await getUserTypeFromRoles(roles);

        if (isAdmin && platformLicense.current_admins >= platformLicense.max_admins) {
          return res.status(platformLicense.enforcement_mode === 'soft' ? 429 : 403).json({
            success: false,
            message: 'Admin license limit exceeded'
          });
        }

        if (!isAdmin && platformLicense.current_users >= platformLicense.max_users) {
          return res.status(platformLicense.enforcement_mode === 'soft' ? 429 : 403).json({
            success: false,
            message: 'User license limit exceeded'
          });
        }
      }

      req.platformLicense = platformLicense;
      // req.platformProductId = platformProductId;
      return next();
    } catch (error) {
      logger.error('Platform product license middleware failed', {
        error: error.message,
        code: error.code || null
      });
      return res.status(error.status || 500).json({
        error: error.message || 'License enforcement failed',
        code: error.code || 'PLATFORM_LICENSE_ENFORCEMENT_FAILED'
      });
    }
  };
}






function enforceLicensedFeature(featureKey) {
  return async (req, res, next) => {
    try {
      const productId = req.license?.product_id;
      if (!productId) {
        return res.status(500).json({ message: 'License context missing for feature check' });
      }
      const { ensureFeatureEnabled } = require('../services/licenseService');
      await ensureFeatureEnabled(productId, featureKey);
      return next();
    } catch (error) {
      return res.status(error.status || 403).json({
        error: error.code || 'LICENSE_FEATURE_DISABLED',
        message: error.message,
      });
    }
  };
}

module.exports = {
  enforceLicense,
  enforceLicenseSIEM,
  licenseMiddleware,
  enforcePlatformProductLicense,
  enforceLicensedFeature,
  checkAuthV2ProductLicense,
};


