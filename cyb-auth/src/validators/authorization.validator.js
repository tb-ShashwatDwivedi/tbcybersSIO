const { body, query } = require('express-validator');

const check = [
  query('product').isString().notEmpty(),
  query('resource').isString().notEmpty(),
  query('action').isString().notEmpty(),
];

const evaluate = [
  body('product').isString().notEmpty(),
  body('resource').isString().notEmpty(),
  body('action').isString().notEmpty(),
];

module.exports = { check, evaluate };
