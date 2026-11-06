const { body } = require('express-validator');
const { containsEmoji } = require('./usernamePolicy');

const PASSWORD_MIN_LENGTH = 12;
const PASSWORD_MAX_LENGTH = 64;
const PASSWORD_COMPLEXITY_PATTERN =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*])\S{12,64}$/;

/** Only these symbols (plus letters/digits) — blocks = + ( ) , emoji, etc. */
const PASSWORD_ALLOWED_CHAR_PATTERN = /^[A-Za-z0-9!@#$%^&*]+$/;

const PASSWORD_COMPLEXITY_MESSAGE =
  'Password must be 12–64 characters long, must not contain spaces, and include at least one uppercase letter, one lowercase letter, one number, and one special character (!@#$%^&*)';

const PASSWORD_INVALID_CHAR_MESSAGE =
  'Password contains invalid characters. Use only letters, numbers, and ! @ # $ % ^ & * (no spaces, emoji, or symbols such as = + ( ) , " \\ /).';

const PASSWORD_EMOJI_MESSAGE =
  `Password cannot contain emoji. ${PASSWORD_INVALID_CHAR_MESSAGE}`;

const PASSWORD_NO_SPACES_MESSAGE = 'Password must not contain spaces';
const PASSWORD_TOO_LONG_MESSAGE = `Password must not exceed ${PASSWORD_MAX_LENGTH} characters`;

function validatePasswordCharacters(password) {
  if (typeof password !== 'string' || password === '') {
    return null;
  }
  if (containsEmoji(password)) {
    return PASSWORD_EMOJI_MESSAGE;
  }
  if (!PASSWORD_ALLOWED_CHAR_PATTERN.test(password)) {
    return PASSWORD_INVALID_CHAR_MESSAGE;
  }
  return null;
}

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
  const charError = validatePasswordCharacters(password);
  if (charError) {
    return charError;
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
  PASSWORD_INVALID_CHAR_MESSAGE,
  isPasswordComplexityValid,
  validatePasswordCharacters,
  validatePasswordComplexity,
  expressPasswordComplexity,
};
