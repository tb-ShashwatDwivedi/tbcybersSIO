const {
  enforcePlatformLimitByAction
} = require('../services/licensingService');

function platformLicenseMiddleware(options = {}) {
  const { action = 'general' } = options;

  return async (req, res, next) => {
    try {
      const license = await enforcePlatformLimitByAction(action);
      req.platformLicense = license;
      return next();
    } catch (error) {
      return res.status(error.status || 403).json({
        error: error.message,
        code: error.code || 'PLATFORM_LICENSE_REJECTED',
        details: error.details || {}
      });
    }
  };
}

module.exports = { platformLicenseMiddleware };
