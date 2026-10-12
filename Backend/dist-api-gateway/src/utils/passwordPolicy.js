const { body } = require('express-validator');

const PASSWORD_MIN_LENGTH = 12;
const PASSWORD_MAX_LENGTH = 64;
const PASSWORD_COMPLEXITY_PATTERN =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*])\S{12,64}$/;

const PASSWORD_COMPLEXITY_MESSAGE =
  'Password must be 12–64 characters long, must not contain spaces, and include at least one uppercase letter, one lowercase letter, one number, and one special character (!@#$%^&*)';

const PASSWORD_NO_SPACES_MESSAGE = 'Password must not contain spaces';
const PASSWORD_TOO_LONG_MESSAGE = `Password must not exceed ${PASSWORD_MAX_LENGTH} characters`;

function isPasswordComplexityValid(password) {
  return typeof password === 'string' && PASSWORD_COMPLEXITY_PATTERN.test(password);
}

function validatePasswordComplexity(password) {
  if (typeof password === 'string' && password.length > PASSWORD_MAX_LENGTH) {
    return PASSWORD_TOO_LONG_MESSAGE;
  }
  if (typeof password === 'string' && /\s/.test(password)) {
    return PASSWORD_NO_SPACES_MESSAGE;
  }
  if (!isPasswordComplexityValid(password)) {
    return PASSWORD_COMPLEXITY_MESSAGE;
  }
  return null;
}

function expressPasswordComplexity(fieldName, { optional = false } = {}) {
  let chain = body(fieldName);
  if (optional) {
    chain = chain.optional({ values: 'falsy' });
  } else {
    chain = chain.notEmpty().withMessage('Password is required');
  }
  return chain
    .isLength({ max: PASSWORD_MAX_LENGTH })
    .withMessage(PASSWORD_TOO_LONG_MESSAGE)
    .custom((value) => {
      if (optional && (value == null || value === '')) {
        return true;
      }
      const policyError = validatePasswordComplexity(value);
      if (policyError) {
        throw new Error(policyError);
      }
      return true;
    });
}

module.exports = {
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_COMPLEXITY_PATTERN,
  PASSWORD_COMPLEXITY_MESSAGE,
  isPasswordComplexityValid,
  validatePasswordComplexity,
  expressPasswordComplexity,
};
