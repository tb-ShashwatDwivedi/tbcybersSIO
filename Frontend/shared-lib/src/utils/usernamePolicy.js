export const USERNAME_MAX_LENGTH = 64;

export const USERNAME_ALLOWED_PATTERN = /^[a-zA-Z0-9._@-]+$/;

export const USERNAME_ALLOWED_HINT =
  "Use only letters, numbers, and . _ - @ (no spaces, emoji, or symbols such as = + ( ) , \" \\ /)";

const FORBIDDEN_USERNAME_CHARS = new Set([
  "+", "=", "!", "#", "$", "%", "^", "&", "*", "(", ")", "[", "]", "{", "}",
  "/", "\\", "?", ":", ";", ",", '"', "'", "<", ">", "~", "|",
]);

const EMOJI_PATTERN = /\p{Extended_Pictographic}/u;

function containsEmoji(value) {
  return EMOJI_PATTERN.test(String(value ?? ""));
}

export function getUsernameValidationError(username) {
  const value = String(username ?? "").trim();
  if (!value) return "Username is required";
  if (/\s/.test(value)) return "Username must not contain spaces";
  if (value.length > USERNAME_MAX_LENGTH) {
    return `Username must be at most ${USERNAME_MAX_LENGTH} characters`;
  }
  if (containsEmoji(value)) {
    return `Username cannot contain emoji. ${USERNAME_ALLOWED_HINT}`;
  }
  for (const ch of value) {
    if (FORBIDDEN_USERNAME_CHARS.has(ch)) {
      return `Username contains invalid characters. ${USERNAME_ALLOWED_HINT}`;
    }
  }
  if (!USERNAME_ALLOWED_PATTERN.test(value)) {
    return `Username contains invalid characters. ${USERNAME_ALLOWED_HINT}`;
  }
  return null;
}

export function assertUsernameAllowed(username, fieldLabel = "Username") {
  const message = getUsernameValidationError(username);
  if (message) {
    const err = new Error(message.replace(/^Username/, fieldLabel));
    err.status = 400;
    throw err;
  }
  return String(username).trim();
}
