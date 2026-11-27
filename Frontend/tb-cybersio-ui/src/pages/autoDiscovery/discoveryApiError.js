/** Flatten SNMP / gateway error bodies for toasts and inline alerts. */
export function formatDiscoveryApiError(error, fallback = 'Request failed') {
  const data = error?.response?.data
  if (!data) return error?.message || fallback
  if (typeof data === 'string') return data

  const parts = []

  if (data.message) parts.push(String(data.message))

  if (Array.isArray(data.details) && data.details.length) {
    parts.push(
      data.details
        .map((d) => (typeof d === 'string' ? d : d?.message || JSON.stringify(d)))
        .join('\n')
    )
  }

  if (data.detail) {
    if (typeof data.detail === 'string') parts.push(data.detail)
    else if (Array.isArray(data.detail)) {
      parts.push(
        data.detail
          .map((d) => {
            if (typeof d === 'string') return d
            const loc = Array.isArray(d?.loc) ? d.loc.join('.') : ''
            const msg = d?.msg || d?.message
            return loc && msg ? `${loc}: ${msg}` : msg || JSON.stringify(d)
          })
          .filter(Boolean)
          .join('\n')
      )
    }
  }

  if (data.error) {
    const e = data.error
    if (typeof e === 'string') parts.push(e)
    else if (e?.message) parts.push(String(e.message))
  }

  if (Array.isArray(data.errors) && data.errors.length) {
    parts.push(
      data.errors
        .map((e) => e?.msg || e?.message || String(e))
        .join('\n')
    )
  }

  const unique = [...new Set(parts.map((p) => p.trim()).filter(Boolean))]
  return unique.join('\n\n') || error?.message || fallback
}