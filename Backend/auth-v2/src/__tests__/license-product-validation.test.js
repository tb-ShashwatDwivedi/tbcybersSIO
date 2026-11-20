import { ValidationError } from '../lib/app-error.js';
import { validateProductLicensePayload } from '../config/license-product-config.js';
import { parseStorageToMB } from '../services/license/license-format.js';
import { assertLicenseDateRange } from '../lib/license-dates.js';

describe('license product validation', () => {
  test('validateProductLicensePayload throws ValidationError not generic 500', () => {
    expect(() =>
      validateProductLicensePayload(1, 'SIEM', 'TBSIEM', { license_key: 'AB12CD34EF56GH78' })
    ).toThrow(ValidationError);
    try {
      validateProductLicensePayload(1, 'SIEM', 'TBSIEM', {});
    } catch (err) {
      expect(err.statusCode).toBe(400);
      expect(err.code).toBe('VALIDATION_ERROR');
    }
  });

  test('parseStorageToMB throws ValidationError for bad input', () => {
    expect(() => parseStorageToMB('nope')).toThrow(ValidationError);
  });

  test('assertLicenseDateRange rejects end before start', () => {
    expect(() =>
      assertLicenseDateRange('2030-01-01T00:00:00.000Z', '2029-01-01T00:00:00.000Z')
    ).toThrow(ValidationError);
  });
});

describe('license date helpers (frontend mirror)', () => {
  // sanity: same algorithm used in tb-rbac licenseUtils.js
  function localDateTimeInputToUtcIso(value) {
    if (value == null || value === '') return value;
    const s = String(value).trim();
    if (/[zZ]$/.test(s) || /[+-]\d{2}:\d{2}$/.test(s)) {
      const d = new Date(s);
      return Number.isNaN(d.getTime()) ? value : d.toISOString();
    }
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
    if (!m) return value;
    const local = new Date(
      Number(m[1]),
      Number(m[2]) - 1,
      Number(m[3]),
      Number(m[4]),
      Number(m[5]),
      Number(m[6] || 0),
      0
    );
    if (Number.isNaN(local.getTime())) return value;
    return local.toISOString();
  }

  test('datetime-local maps through Date local components to UTC ISO', () => {
    const iso = localDateTimeInputToUtcIso('2026-11-16T01:36');
    const asDate = new Date(iso);
    expect(asDate.getFullYear()).toBe(2026);
    expect(asDate.getMonth()).toBe(10);
    expect(asDate.getDate()).toBe(16);
    expect(asDate.getHours()).toBe(1);
    expect(asDate.getMinutes()).toBe(36);
  });
});