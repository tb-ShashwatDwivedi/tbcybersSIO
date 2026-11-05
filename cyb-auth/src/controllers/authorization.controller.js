const asyncHandler = require('../lib/async-handler');
const { ok } = require('../lib/http-response');
const authorizationService = require('../services/authorization.service');
const auditService = require('../services/audit.service');

const check = asyncHandler(async (req, res) => {
  const { product, resource, action } = req.query;
  const result = await authorizationService.evaluate(req.auth.userId, req.auth.tenantId, {
    product,
    resource,
    action,
  });

  await auditService.log({
    tenantId: req.auth.tenantId,
    eventType:
      result.decision === 'ALLOW' ? 'AUTHORIZATION_ALLOWED' : 'AUTHORIZATION_DENIED',
    actorUserId: req.auth.userId,
    productCode: product,
    resourceCode: resource,
    actionCode: action,
    permissionKey: result.permissionKey,
    decision: result.decision,
  });

  ok(res, result);
});

const evaluate = asyncHandler(async (req, res) => {
  const { product, resource, action } = req.body;
  const result = await authorizationService.evaluate(req.auth.userId, req.auth.tenantId, {
    product,
    resource,
    action,
  });
  ok(res, result);
});

module.exports = { check, evaluate };
