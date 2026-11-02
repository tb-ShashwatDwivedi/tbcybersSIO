export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 64;

export const PASSWORD_PATTERN =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*])\S{12,64}$/;

export const PASSWORD_ALLOWED_CHAR_PATTERN = /^[A-Za-z0-9!@#$%^&*]+$/;

export const PASSWORD_COMPLEXITY_MESSAGE =
  'Password must be 12–64 characters long, must not contain spaces, and include at least one uppercase letter, one lowercase letter, one number, and one special character (!@#$%^&*)';

export const PASSWORD_INVALID_CHAR_MESSAGE =
  'Password contains invalid characters. Use only letters, numbers, and ! @ # $ % ^ & * (no spaces, emoji, or symbols such as = + ( ) , " \\ /).';

const EMOJI_PATTERN = /\p{Extended_Pictographic}/u;

function containsEmoji(value) {
  return EMOJI_PATTERN.test(String(value ?? ""));
}

export function validatePasswordCharacters(password) {
  if (password == null || password === "") {
    return null;
  }
  if (containsEmoji(password)) {
    return `Password cannot contain emoji. ${PASSWORD_INVALID_CHAR_MESSAGE}`;
  }
  if (!PASSWORD_ALLOWED_CHAR_PATTERN.test(String(password))) {
    return PASSWORD_INVALID_CHAR_MESSAGE;
  }
  return null;
}

export function isPasswordComplexityValid(password) {
  return typeof password === 'string' && PASSWORD_PATTERN.test(password);
}

/** Field-level errors for forms (e.g. user create modal) */
export function checkPasswordComplexity(password, { maxLength = PASSWORD_MAX_LENGTH } = {}) {
  const errors = {
    whitespace: '',
    minLength: '',
    maxLength: '',
    invalidChar: '',
    uppercase: '',
    lowercase: '',
    digits: '',
    specialChar: '',
  };

  if (password) {
    const charError = validatePasswordCharacters(password);
    if (charError) {
      errors.invalidChar = charError;
    }
  }

  if (password && /\s/.test(password)) {
    errors.whitespace = 'Password must not contain spaces';
  }
  if (!password || password.length < PASSWORD_MIN_LENGTH) {
    errors.minLength = `Password must be at least ${PASSWORD_MIN_LENGTH} characters long`;
  }
  if (password && password.length > maxLength) {
    errors.maxLength = `Password must not exceed ${maxLength} characters`;
  }
  if (password && !/[A-Z]/.test(password)) {
    errors.uppercase = 'Password must contain at least one uppercase letter';
  }
  if (password && !/[a-z]/.test(password)) {
    errors.lowercase = 'Password must contain at least one lowercase letter';
  }
  if (password && !/[0-9]/.test(password)) {
    errors.digits = 'Password must contain at least one number';
  }
  if (password && !/[!@#$%^&*]/.test(password)) {
    errors.specialChar =
      'Password must contain at least one special character (!@#$%^&*)';
  }

  const isValid = Object.values(errors).every((msg) => !msg);
  return { isValid, errors };
}

/** Single message for react-hook-form / signup (max-length before generic policy text) */
export function getPasswordValidationError(password) {
  if (password == null || password === '') {
    return null;
  }
  const charError = validatePasswordCharacters(password);
  if (charError) {
    return charError;
  }
  const { isValid, errors } = checkPasswordComplexity(password);
  if (isValid) {
    return null;
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return errors.maxLength;
  }
  if (/\s/.test(password)) {
    return errors.whitespace;
  }
  const parts = Object.values(errors).filter(Boolean);
  return parts.length ? parts.join('. ') : PASSWORD_COMPLEXITY_MESSAGE;
}
