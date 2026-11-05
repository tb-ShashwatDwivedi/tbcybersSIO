/**
 * Convert AD objectGUID Buffer to canonical UUID string.
 */
export function objectGuidToUuid(buf) {
  if (!buf || !Buffer.isBuffer(buf) || buf.length !== 16) {
    return null;
  }
  const b = Buffer.from(buf);
  const parts = [
    b.readUInt32LE(0).toString(16).padStart(8, '0'),
    b.readUInt16LE(4).toString(16).padStart(4, '0'),
    b.readUInt16LE(6).toString(16).padStart(4, '0'),
    b.subarray(8, 10).toString('hex'),
    b.subarray(10, 16).toString('hex'),
  ];
  return parts.join('-');
}

export function resolveExternalSubject(attributes) {
  if (attributes.objectGUID) {
    const raw = Array.isArray(attributes.objectGUID)
      ? attributes.objectGUID[0]
      : attributes.objectGUID;
    const asBuf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
    const uuid = objectGuidToUuid(asBuf);
    if (uuid) return uuid;
  }
  const entryUUID = firstAttr(attributes, 'entryUUID');
  if (entryUUID) return String(entryUUID);
  const dn = firstAttr(attributes, 'dn') || attributes.dn;
  if (dn) return `dn:${dn}`;
  return null;
}

export function firstAttr(attributes, name) {
  const v = attributes[name];
  if (v == null) return null;
  return Array.isArray(v) ? v[0] : v;
}

/** AD ACCOUNTDISABLE bit */
export const ADS_UF_ACCOUNTDISABLE = 0x0002;

export function isAdAccountDisabled(userAccountControl) {
  const n = parseInt(userAccountControl, 10);
  if (!Number.isFinite(n)) return false;
  return (n & ADS_UF_ACCOUNTDISABLE) !== 0;
}
