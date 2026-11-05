const { validationResult } = require('express-validator');
const AppError = require('../lib/app-error');

function validateRequest(validations) {
  return async (req, res, next) => {
    await Promise.all(validations.map((rule) => rule.run(req)));

    const result = validationResult(req);
    if (!result.isEmpty()) {
      return next(
        AppError.badRequest('Validation failed', result.array({ onlyFirstError: false }))
      );
    }

    next();
  };
}

module.exports = validateRequest;
