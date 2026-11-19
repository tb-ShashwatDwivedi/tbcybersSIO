/** Product license field rules (ported from legacy gateway). */
import { ValidationError } from '../lib/app-error.js';

export const LEGACY_PRODUCT_ID_MAP = {
  1: 'TBSIEM',
  2: 'TBSYSLOG',
  3: 'TBUEBA',
  4: 'TBSOAR',
  5: 'TBVA',
  6: 'TBIAM',
  7: 'TBNAC',
  8: 'TBPATCH',
  9: 'TBPAM',
  10: 'ASTRAAI',
};

export const METADATA_FIELDS = [
  'max_users',
  'max_assets',
  'asset_scope',
  'max_soc_analyst_users',
  'max_enterprise_users',
  'max_enterprise_entities',
  'max_enterprise_applications',
  'max_devices',
  'max_scans',
  'itdr_capability',
  'password_vault_capability',
  'mfa_capability',
  'aaa_capability',
  'captive_portal_capability',
  'va_capability',
  'current_eps',
  'current_storage_gb',
  'current_soc_analyst_users',
  'current_enterprise_users',
  'current_enterprise_entities',
  'current_enterprise_applications',
  'current_devices',
  'current_scans',
];

const PRODUCT_REQUIRED_FIELDS = {
  TBSIEM: { capacity: ['eps_value', 'storage_value'], features: [] },
  TBSYSLOG: { capacity: ['eps_value', 'storage_value'], features: [] },
  TBSOAR: { capacity: ['max_soc_analyst_users'], features: [] },
  TBUEBA: {
    capacity: ['max_enterprise_users', 'max_enterprise_entities'],
    features: ['itdr_capability'],
  },
  TBVA: { capacity: [], features: [] },
  TBIAM: {
    capacity: ['max_enterprise_users', 'max_enterprise_applications'],
    features: ['mfa_capability'],
  },
  TBNAC: {
    capacity: ['max_enterprise_entities'],
    features: ['aaa_capability', 'captive_portal_capability'],
  },
  TBPATCH: {
    capacity: ['max_enterprise_entities'],
    features: ['va_capability'],
  },
  TBPAM: { capacity: ['max_devices'], features: ['password_vault_capability'] },
  ASTRAAI: { capacity: [], features: [] },
};

const FIELD_LABELS = {
  eps_value: 'Max EPS',
  storage_value: 'Max Storage (GB)',
  max_soc_analyst_users: 'Max SOC Analyst Users',
  max_enterprise_users: 'Max Enterprise Users',
  max_enterprise_entities: 'Max Enterprise Entities',
  max_enterprise_applications: 'Max Enterprise Applications',
  max_devices: 'Max Devices',
  itdr_capability: 'ITDR Capability',
  password_vault_capability: 'Password Vault Capability',
  mfa_capability: 'MFA Capability',
  aaa_capability: 'AAA Capability',
  captive_portal_capability: 'Captive Portal Capability',
  va_capability: 'VA Capability',
};

export function getProductKey(productId, productName = '', productCode = '') {
  const byId = LEGACY_PRODUCT_ID_MAP[Number(productId)];
  if (byId) return byId;
  if (productCode) {
    return String(productCode).trim().toUpperCase().replace(/\s+/g, '');
  }
  return String(productName).trim().toUpperCase().replace(/\s+/g, '');
}

function getPayloadValue(payload, field) {
  if (payload[field] !== undefined && payload[field] !== null && payload[field] !== '') {
    return payload[field];
  }
  if (payload.metadata && payload.metadata[field] != null && payload.metadata[field] !== '') {
    return payload.metadata[field];
  }
  return undefined;
}

export function validateProductLicensePayload(productId, productName, productCode, payload = {}) {
  const productKey = getProductKey(productId, productName, productCode);
  const rules = PRODUCT_REQUIRED_FIELDS[productKey];
  if (!rules) return;

  const errors = [];
  for (const field of rules.capacity || []) {
    const value = getPayloadValue(payload, field);
    const num = Number(value);
    if (value == null || value === '' || !Number.isFinite(num) || num <= 0) {
      errors.push(`${FIELD_LABELS[field] || field} is required and must be greater than 0`);
    }
  }
  for (const field of rules.features || []) {
    const value = getPayloadValue(payload, field);
    if (value == null || value === '') {
      errors.push(`${FIELD_LABELS[field] || field} is required`);
    } else if (!['Yes', 'No', 'yes', 'no'].includes(String(value))) {
      errors.push(`${FIELD_LABELS[field] || field} must be Yes or No`);
    }
  }
  if (errors.length) {
    throw new ValidationError(errors.join('; '));
  }
}
