const { body } = require('express-validator');

const create = [
  body('username').isString().trim().notEmpty(),
  body('email').isEmail(),
  body('password').isString().isLength({ min: 8 }),
  body('displayName').optional().isString(),
];

module.exports = { create };
