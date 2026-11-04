const AppError = require('../lib/app-error');

function authorizeTenant(req, res, next) {
  const requestedTenantId =
    req.params.tenantId || req.body.tenantId || req.query.tenantId;

  if (requestedTenantId && requestedTenantId !== req.auth.tenantId) {
    return next(AppError.forbidden('Cross-tenant access is not allowed'));
  }

  next();
}

module.exports = authorizeTenant;
