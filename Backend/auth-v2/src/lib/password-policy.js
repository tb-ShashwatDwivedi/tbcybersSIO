import { verifyPassword } from './password.js';

/** Built-in fallback when a tenant row has no settings.password yet (prefer DB seed/backfill). */
const PLATFORM_PASSWORD_POLICY_TEMPLATE = {
  complexity: {
    enabled: true,
    min_length: 12,
    require_uppercase: true,
    require_lowercase: true,
    require_digit: true,
    require_special: true,
    disallow_username_email: true,
    history_count: 5,
  },
  rotation: {
    enabled: false,
    max_age_days: 90,
    warn_before_days: 14,
  },
};

function parsePositiveInt(value, fallback, { min = 1, max = 3650 } = {}) {
  const n = parseInt(value, 10);
  if (!Number.isFinite(n) || n < min) return fallback;
  return Math.min(n, max);
}

function parseBool(value, fallback) {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return fallback;
}

export function getDefaultPasswordPolicy() {
  return {
    complexity: { ...PLATFORM_PASSWORD_POLICY_TEMPLATE.complexity },
    rotation: { ...PLATFORM_PASSWORD_POLICY_TEMPLATE.rotation },
  };
}

/** Initial `tenants.settings.password` blob for new/backfilled tenants. */
export function getInitialPasswordSettingsForTenant() {
  const d = getDefaultPasswordPolicy();
  return {
    complexity: { ...d.complexity },
    rotation: { ...d.rotation },
  };
}

export function mergeTenantSettingsWithPasswordDefaults(settings) {
  const base = settings && typeof settings === 'object' ? { ...settings } : {};
  if (!base.password || typeof base.password !== 'object') {
    base.password = getInitialPasswordSettingsForTenant();
  }
  return base;
}

export function getPasswordPolicyFromTenantSettings(settings) {
  const defaults = getDefaultPasswordPolicy();
  const root = settings && typeof settings === 'object' ? settings : {};
  const password = root.password && typeof root.password === 'object' ? root.password : {};
  const complexity = password.complexity && typeof password.complexity === 'object' ? password.complexity : {};
  const rotation = password.rotation && typeof password.rotation === 'object' ? password.rotation : {};

  return {
    complexity: {
      enabled: parseBool(complexity.enabled, defaults.complexity.enabled),
      min_length: parsePositiveInt(
        complexity.min_length ?? complexity.minLength,
        defaults.complexity.min_length,
        { min: 8, max: 128 }
      ),
      require_uppercase: parseBool(
        complexity.require_uppercase ?? complexity.requireUppercase,
        defaults.complexity.require_uppercase
      ),
      require_lowercase: parseBool(
        complexity.require_lowercase ?? complexity.requireLowercase,
        defaults.complexity.require_lowercase
      ),
      require_digit: parseBool(
        complexity.require_digit ?? complexity.requireDigit,
        defaults.complexity.require_digit
      ),
      require_special: parseBool(
        complexity.require_special ?? complexity.requireSpecial,
        defaults.complexity.require_special
      ),
      disallow_username_email: parseBool(
        complexity.disallow_username_email ?? complexity.disallowUsernameEmail,
        defaults.complexity.disallow_username_email
      ),
      history_count: parsePositiveInt(
        complexity.history_count ?? complexity.historyCount,
        defaults.complexity.history_count,
        { min: 0, max: 24 }
      ),
    },
    rotation: {
      enabled: parseBool(rotation.enabled, defaults.rotation.enabled),
      max_age_days: parsePositiveInt(
        rotation.max_age_days ?? rotation.maxAgeDays,
        defaults.rotation.max_age_days,
        { min: 1, max: 3650 }
      ),
      warn_before_days: parsePositiveInt(
        rotation.warn_before_days ?? rotation.warnBeforeDays,
        defaults.rotation.warn_before_days,
        { min: 0, max: 90 }
      ),
    },
  };
}

export function validatePasswordComplexity(plain, policy, context = {}) {
  const errors = [];
  const complexity = policy?.complexity;
  if (!complexity?.enabled) return { ok: true, errors };

  const password = String(plain ?? '');
  if (password.length < complexity.min_length) {
    errors.push(`Password must be at least ${complexity.min_length} characters`);
  }
  if (complexity.require_uppercase && !/[A-Z]/.test(password)) {
    errors.push('Password must include an uppercase letter');
  }
  if (complexity.require_lowercase && !/[a-z]/.test(password)) {
    errors.push('Password must include a lowercase letter');
  }
  if (complexity.require_digit && !/\d/.test(password)) {
    errors.push('Password must include a digit');
  }
  if (complexity.require_special && !/[^A-Za-z0-9]/.test(password)) {
    errors.push('Password must include a special character');
  }

  if (complexity.disallow_username_email) {
    const lower = password.toLowerCase();
    const username = String(context.username || '').toLowerCase();
    const email = String(context.email || '').toLowerCase();
    const localPart = email.includes('@') ? email.split('@')[0] : email;
    if (username && username.length >= 3 && lower.includes(username)) {
      errors.push('Password must not contain your username');
    }
    if (localPart && localPart.length >= 3 && lower.includes(localPart)) {
      errors.push('Password must not contain your email');
    }
  }

  return { ok: errors.length === 0, errors };
}

export async function validatePasswordAgainstPolicy(plain, policy, context = {}) {
  const complexityResult = validatePasswordComplexity(plain, policy, context);
  if (!complexityResult.ok) {
    return complexityResult;
  }

  const historyCount = policy?.complexity?.history_count ?? 0;
  const previousHashes = Array.isArray(context.previousHashes) ? context.previousHashes : [];
  if (historyCount > 0 && previousHashes.length > 0) {
    const toCheck = previousHashes.slice(0, historyCount);
    for (const hash of toCheck) {
      if (hash && (await verifyPassword(hash, plain))) {
        return { ok: false, errors: ['Password was used recently; choose a different password'] };
      }
    }
  }

  return { ok: true, errors: [] };
}

export function isPasswordExpired(credential, rotationPolicy, now = new Date()) {
  if (!rotationPolicy?.enabled) return false;
  if (!credential?.password_changed_at) return false;
  const changed = new Date(credential.password_changed_at);
  if (Number.isNaN(changed.getTime())) return false;
  const maxAgeMs = rotationPolicy.max_age_days * 24 * 60 * 60 * 1000;
  return now.getTime() - changed.getTime() > maxAgeMs;
}

export function mergePasswordPolicySettings(existing, partial) {
  const base = getPasswordPolicyFromTenantSettings({ password: existing });
  const next = { ...existing };

  if (partial.complexity) {
    next.complexity = { ...base.complexity, ...partial.complexity };
  }
  if (partial.rotation) {
    next.rotation = { ...base.rotation, ...partial.rotation };
  }
  return next;
}
