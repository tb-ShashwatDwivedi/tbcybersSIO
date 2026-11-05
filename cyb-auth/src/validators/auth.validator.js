const { body } = require('express-validator');

const login = [
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').isString().notEmpty().withMessage('Password is required'),
  body('tenantSlug').optional().isString(),
];

module.exports = { login };
