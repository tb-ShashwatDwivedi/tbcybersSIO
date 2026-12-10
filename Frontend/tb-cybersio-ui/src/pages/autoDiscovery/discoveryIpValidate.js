const IPV4_RE =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/

export function parseIpv4ToInt(ip) {
  const s = String(ip || '').trim()
  if (!IPV4_RE.test(s)) return null
  const octets = s.split('.').map(Number)
  return (
    ((octets[0] << 24) >>> 0) +
    ((octets[1] << 16) >>> 0) +
    ((octets[2] << 8) >>> 0) +
    (octets[3] >>> 0)
  )
}

export function isValidIpv4(ip) {
  return parseIpv4ToInt(ip) != null
}

function validateIpRangeOrdered(startTrim, endTrim) {
  const a = parseIpv4ToInt(startTrim)
  const b = parseIpv4ToInt(endTrim)
  if (a == null) return 'Enter a valid start IP (e.g. 10.10.10.1)'
  if (b == null) return 'Enter a valid end IP (e.g. 10.10.10.254)'
  if (a > b) return 'Start IP must be less than or equal to end IP'
  return null
}

/** Inline only: valid IPv4 per filled field; start ≤ end when both set. No “fill both” message. */
export function validateIpRange(start, end) {
  const startTrim = String(start || '').trim()
  const endTrim = String(end || '').trim()
  if (!startTrim && !endTrim) return null
  if (startTrim && !endTrim) {
    return isValidIpv4(startTrim)
      ? null
      : 'Enter a valid start IP (e.g. 10.10.10.1)'
  }
  if (endTrim && !startTrim) {
    return isValidIpv4(endTrim)
      ? null
      : 'Enter a valid end IP (e.g. 10.10.10.254)'
  }
  return validateIpRangeOrdered(startTrim, endTrim)
}

export function isCompleteIpRangeValid(start, end) {
  const startTrim = String(start || '').trim()
  const endTrim = String(end || '').trim()
  if (!startTrim || !endTrim) return false
  return validateIpRangeOrdered(startTrim, endTrim) === null
}

function validateCidr(value) {
  const v = String(value || '').trim()
  const slash = v.indexOf('/')
  if (slash <= 0) return 'Invalid CIDR (expected e.g. 10.0.0.0/24)'
  const host = v.slice(0, slash)
  const prefix = Number(v.slice(slash + 1))
  if (!isValidIpv4(host)) return `Invalid network address in "${v}"`
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    return `Invalid prefix length in "${v}" (use 0–32)`
  }
  return null
}

function validateRangeString(value) {
  const v = String(value || '').trim()
  const parts = v.split(/\s*-\s*/)
  if (parts.length !== 2) return `Invalid range in "${v}" (use start - end)`
  const startTrim = parts[0].trim()
  const endTrim = parts[1].trim()
  if (!startTrim || !endTrim) return `Invalid range in "${v}" (use start - end)`
  return validateIpRangeOrdered(startTrim, endTrim)
}

/** Single IP, CIDR, or hyphen range — for CSV schedule targets. */
export function validateDiscoveryTargetValue(value) {
  const v = String(value || '').trim()
  if (!v) return 'Target value is required'
  if (v.includes('/')) return validateCidr(v)
  if (/\s*-\s*/.test(v)) return validateRangeString(v)
  if (!isValidIpv4(v)) return `Invalid IP address "${v}"`
  return null
}