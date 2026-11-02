/**
 * Local CyberSIO usernames — no spaces, symbols, emoji, or formula characters.
 * Allowed: letters, digits, . _ - @
 */

const USERNAME_MAX_LENGTH = 64;

const USERNAME_ALLOWED_PATTERN = /^[a-zA-Z0-9._@-]+$/;

const FORBIDDEN_USERNAME_CHARS = new Set([
  '+', '=', '!', '#', '$', '%', '^', '&', '*', '(', ')', '[', ']', '{', '}',
  '/', '\\', '?', ':', ';', ',', '"', "'", '<', '>', '~', '|',
]);

/** Emoji and other pictographic symbols (Unicode property). */
const EMOJI_PATTERN = /\p{Extended_Pictographic}/u;

const USERNAME_ALLOWED_HINT =
  'Use only letters, numbers, and . _ - @ (no spaces, emoji, or symbols such as = + ( ) , " \\ /)';

function containsEmoji(value) {
  return EMOJI_PATTERN.test(String(value ?? ''));
}

function findForbiddenUsernameChar(value) {
  const s = String(value ?? '');
  for (const ch of s) {
    if (FORBIDDEN_USERNAME_CHARS.has(ch)) return ch;
  }
  return null;
}

function assertUsernameAllowed(username, fieldLabel = 'Username') {
  const value = String(username ?? '').trim();
  if (!value) {
    const err = new Error(`${fieldLabel} is required`);
    err.status = 400;
    throw err;
  }
  if (/\s/.test(value)) {
    const err = new Error(`${fieldLabel} must not contain spaces`);
    err.status = 400;
    throw err;
  }
  if (value.length > USERNAME_MAX_LENGTH) {
    const err = new Error(`${fieldLabel} must be at most ${USERNAME_MAX_LENGTH} characters`);
    err.status = 400;
    throw err;
  }
  if (containsEmoji(value)) {
    const err = new Error(`${fieldLabel} cannot contain emoji. ${USERNAME_ALLOWED_HINT}`);
    err.status = 400;
    throw err;
  }
  const bad = findForbiddenUsernameChar(value);
  if (bad || !USERNAME_ALLOWED_PATTERN.test(value)) {
    const err = new Error(`${fieldLabel} contains invalid characters. ${USERNAME_ALLOWED_HINT}`);
    err.status = 400;
    throw err;
  }
  return value;
}

module.exports = {
  USERNAME_MAX_LENGTH,
  USERNAME_ALLOWED_PATTERN,
  USERNAME_ALLOWED_HINT,
  containsEmoji,
  findForbiddenUsernameChar,
  assertUsernameAllowed,
};
