const PRODUCT_ID_MAP = {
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

const PRODUCT_CAPACITY_FIELDS = {
  // Keep SIEM/SYSLOG on the previous dedicated EPS/Storage UI block in LicensePanel.
  TBSIEM: [],
  TBSYSLOG: [],
  TBSOAR: [{ key: 'max_soc_analyst_users', label: 'Max SOC Analyst Users', currentLabel: 'Current Users' }],
  TBUEBA: [
    { key: 'max_enterprise_users', label: 'Max Enterprise Users', currentLabel: 'Current Users' },
    { key: 'max_enterprise_entities', label: 'Max Enterprise Entities', currentLabel: 'Current Entities' },
  ],
  TBVA: [
    { key: 'max_scans', label: 'Max Scans', currentLabel: 'Current Scans' },
    { key: 'max_assets', label: 'Max Assets', currentLabel: 'Current Assets' },
  ],
  TBIAM: [
    { key: 'max_enterprise_users', label: 'Max Enterprise Users', currentLabel: 'Current Users' },
    { key: 'max_enterprise_applications', label: 'Max Enterprise Applications', currentLabel: 'Current Applications' },
  ],
  TBNAC: [{ key: 'max_enterprise_entities', label: 'Max Enterprise Entities', currentLabel: 'Current Entities' }],
  TBPATCH: [{ key: 'max_enterprise_entities', label: 'Max Enterprise Entities', currentLabel: 'Current Entities' }],
  TBPAM: [{ key: 'max_devices', label: 'Max Devices', currentLabel: 'Current Devices' }],
  ASTRAAI: [],
};

const PRODUCT_FEATURE_FIELDS = {
  TBUEBA: [{ key: 'itdr_capability', label: 'ITDR Capability' }],
  TBPAM: [{ key: 'password_vault_capability', label: 'Password Vault Capability' }],
  TBIAM: [{ key: 'mfa_capability', label: 'MFA Capability' }],
  TBNAC: [
    { key: 'aaa_capability', label: 'AAA Capability' },
    { key: 'captive_portal_capability', label: 'Captive Portal Capability' },
  ],
  TBPATCH: [{ key: 'va_capability', label: 'VA Capability' }],
};

const CURRENT_KEY_MAP = {
  max_soc_analyst_users: 'current_soc_analyst_users',
  max_enterprise_users: 'current_enterprise_users',
  max_enterprise_entities: 'current_enterprise_entities',
  max_enterprise_applications: 'current_enterprise_applications',
  max_devices: 'current_devices',
  max_scans: 'current_scans',
  max_assets: 'current_assets',
};

const toNumber = (value) => {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const normalizeProductName = (name = '') => String(name).trim().toUpperCase().replace(/\s+/g, '');

const getProductKey = (license = {}) => PRODUCT_ID_MAP[Number(license.product_id)] || normalizeProductName(license.product_name);

const normalizeFeatureValue = (value) => {
  if (value == null || value === '') return 'No';
  const normalized = String(value).trim();
  if (normalized.toLowerCase() === 'yes') return 'Yes';
  if (normalized.toLowerCase() === 'no') return 'No';
  return normalized;
};

export function getLicenseDetailRows(license = {}, utilSnapshot = null) {
  const productKey = getProductKey(license);
  const capacityDefs = PRODUCT_CAPACITY_FIELDS[productKey] || [];
  const featureDefs = PRODUCT_FEATURE_FIELDS[productKey] || [];
  const metadata = license.metadata && typeof license.metadata === 'object' ? license.metadata : {};

  const utilByAttribute = {};
  (utilSnapshot?.utilization || []).forEach((item) => {
    if (item?.attribute) utilByAttribute[item.attribute] = item;
  });

  const utilFeaturesByAttribute = {};
  (utilSnapshot?.features || []).forEach((item) => {
    if (item?.attribute) utilFeaturesByAttribute[item.attribute] = item;
  });

  const capacityRows = capacityDefs
    .map((def) => {
      const util = utilByAttribute[def.key];
      const max = toNumber(util?.maximum ?? metadata[def.key] ?? license[def.key]);
      if (max == null || max <= 0) return null;

      const currentFromLicense = toNumber(metadata[CURRENT_KEY_MAP[def.key]] ?? license[CURRENT_KEY_MAP[def.key]]);
      return {
        key: def.key,
        label: util?.label || def.label,
        currentLabel: util?.currentLabel || def.currentLabel,
        max,
        current: toNumber(util?.current) ?? currentFromLicense ?? 0,
      };
    })
    .filter(Boolean);

  const featureRows = featureDefs.map((def) => {
    const utilFeature = utilFeaturesByAttribute[def.key];
    const raw = utilFeature?.value ?? metadata[def.key] ?? license[def.key];
    return {
      key: def.key,
      label: def.label,
      value: normalizeFeatureValue(raw),
      enabled: utilFeature?.enabled ?? normalizeFeatureValue(raw).toLowerCase() === 'yes',
    };
  });

  const infoRows = [];
  if (license.enforcement_mode) infoRows.push({ key: 'enforcement_mode', label: 'Enforcement', value: license.enforcement_mode });
  if (license.grace_days != null) infoRows.push({ key: 'grace_days', label: 'Grace Days', value: license.grace_days });

  return { capacityRows, featureRows, infoRows };
}
