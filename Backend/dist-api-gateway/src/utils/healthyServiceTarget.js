const axios = require('axios');
const https = require('https');
const logger = require('./logger');

const proxyAgent = new https.Agent({
  rejectUnauthorized: false
});

const SERVICE_TARGET_CACHE_TTL_MS =
  parseInt(process.env.SERVICE_TARGET_CACHE_TTL_MS, 10) || 10000;

const SERVICE_HEALTH_TIMEOUT_MS =
  parseInt(process.env.SERVICE_HEALTH_TIMEOUT_MS, 10) || 30000;

const HEALTHY_TARGET_CACHE = new Map();

const parseServiceTargets = (rawValue, fallbackValue) => {
  if (!rawValue && !fallbackValue) return [];

  let value = String(rawValue || fallbackValue || '').trim();

  if ((value.startsWith("'") && value.endsWith("'")) || (value.startsWith('"') && value.endsWith('"'))) {
    value = value.slice(1, -1).trim();
  }

  if (!value) return [];

  if (value.startsWith('[')) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    } catch (error) {
      logger.warn('Failed to parse service target JSON array', {
        value,
        error: error.message
      });
    }
  }

  if (value.includes(',')) {
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return [value];
};

const stripTargetSuffix = (target, suffixToStrip) => {
  let normalized = target.trim().replace(/\/+$/, '');

  if (suffixToStrip && normalized.endsWith(suffixToStrip)) {
    normalized = normalized.slice(0, normalized.length - suffixToStrip.length);
  }

  return normalized;
};

const getHealthyServiceTarget = async (options = {}) => {
  const {
    serviceName = 'service',
    envVarName,
    fallbackTarget,
    healthPath = '/health',
    targetSuffixToStrip
  } = options;

  const now = Date.now();
  const cachedTarget = HEALTHY_TARGET_CACHE.get(serviceName);

  if (cachedTarget && now - cachedTarget.checkedAt < SERVICE_TARGET_CACHE_TTL_MS) {
    return cachedTarget.target;
  }

  const candidates = parseServiceTargets(
    envVarName ? process.env[envVarName] : null,
    fallbackTarget
  ).map((target) => ({
    original: target,
    proxyTarget: stripTargetSuffix(target, targetSuffixToStrip)
  }));

  for (const candidate of candidates) {
    const healthUrl = `${candidate.original.replace(/\/+$/, '')}${healthPath}`;
    const requestOptions = {
      timeout: SERVICE_HEALTH_TIMEOUT_MS
    };

    if (candidate.original.startsWith('https://')) {
      requestOptions.httpsAgent = proxyAgent;
    }

    try {
      const response = await axios.get(healthUrl, requestOptions);

      if (response.status >= 200 && response.status < 300) {
        HEALTHY_TARGET_CACHE.set(serviceName, {
          target: candidate.proxyTarget,
          checkedAt: Date.now()
        });

        logger.info('Healthy service discovered', {
          service: serviceName,
          target: candidate.proxyTarget
        });

        return candidate.proxyTarget;
      }
    } catch (error) {
      logger.warn('Service target health check failed', {
        service: serviceName,
        target: candidate.original,
        healthUrl,
        error: error.message
      });
    }
  }

  HEALTHY_TARGET_CACHE.delete(serviceName);
  return null;
};

const resetHealthyServiceTargetCache = () => {
  HEALTHY_TARGET_CACHE.clear();
};

module.exports = {
  parseServiceTargets,
  stripTargetSuffix,
  getHealthyServiceTarget,
  resetHealthyServiceTargetCache
};
