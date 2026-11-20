const express = require('express');
const { asyncHandler } = require('../middleware/errorHandler');
const { encryptClientConfigObject } = require('../utils/clientConfigCrypto');

const router = express.Router();

const parseProductsEnv = () => {
  const raw = process.env.Products;
  if (raw == null || raw === '') {
    return [];
  }
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
};

const envFeatureFlag = (name) => {
  const value = process.env[name];
  if (value == null || value === '') {
    return '0';
  }
  return String(value);
};

/** Product/module toggles from gateway .env (SIEM_*, VA, PATCH, …). */
const buildConfigurationFromEnv = () => [
  {
    siem: {
      comprehensive: envFeatureFlag('SIEM_COMPREHENSIVE'),
      dashboard: envFeatureFlag('SIEM_DASHBOARD'),
      syslog: envFeatureFlag('SIEM_SYSLOG'),
    },
  },
  { va: envFeatureFlag('VA') },
  { patch: envFeatureFlag('PATCH') },
  { nac: envFeatureFlag('NAC') },
  { iam: envFeatureFlag('IAM') },
  { ueba: envFeatureFlag('UEBA') },
  { pam: envFeatureFlag('PAM') },
  { third: envFeatureFlag('THIRD') },
  { soar: envFeatureFlag('SOAR') },
  { logs: envFeatureFlag('LOGS') },
  { tacacs: envFeatureFlag('TACACS') },
  { coretbIAM: envFeatureFlag('CORETB_IAM') },
  { chatbot: envFeatureFlag('CHATBOT') },
];

const buildClientConfigFromEnv = () => {
  const sync = process.env.PATCH_API_TIMEOUT_SYNC;
  const packageTransfer = process.env.PATCH_API_TIMEOUT_PACKAGE_TRANSFER;

  const patchApiTimeout = {};
  if (sync != null && sync !== '') {
    patchApiTimeout.SYNC = Number(sync);
  }
  if (packageTransfer != null && packageTransfer !== '') {
    patchApiTimeout.PACKAGE_TRANSFER = Number(packageTransfer);
  }

  return {
    REACT_APP_URL: process.env.REACT_APP_URL,
    SIEM: process.env.SIEM,
    VA: process.env.VA,
    PATCH: process.env.PATCH,
    IAM: process.env.IAM,
    TB_PAM_BACKEND_API: process.env.TB_PAM_BACKEND_API,
    Antivirus: process.env.Antivirus,
    CiscoPrime: process.env.CiscoPrime,
    FortiAnalyzer: process.env.FortiAnalyzer,
    FortiManager: process.env.FortiManager,
    GaujShield: process.env.GaujShield,
    TB_PAM_LUNA_URL: process.env.TB_PAM_LUNA_URL,
    BASE_URL: process.env.BASE_URL,
    BASE_VIDEO_URL: process.env.BASE_VIDEO_URL,
    AISOC_NGSIEM_Refresh_Time: process.env.AISOC_NGSIEM_Refresh_Time,
    idleTimeout: process.env.idleTimeout,
    PROBE_TIMEOUT_MS: process.env.PROBE_TIMEOUT_MS,
    BACKEND_CACHE_TTL_MS: process.env.BACKEND_CACHE_TTL_MS,
    MFE_CACHE_PREFIX: process.env.MFE_CACHE_PREFIX,
    Products: parseProductsEnv(),
    PATCH_API_TIMEOUT: patchApiTimeout,
    Configuration: buildConfigurationFromEnv(),
  };
};

/**
 * Public client config (encrypted field values), sourced from gateway .env.
 */
router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const plain = buildClientConfigFromEnv();
    res.json(encryptClientConfigObject(plain));
  })
);

module.exports = router;