import { validateDiscoveryTargetValue } from './discoveryIpValidate'

/** One CSV line — supports quoted fields. */
function parseCsvLine(line) {
  const out = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '"') {
      inQuotes = !inQuotes
      continue
    }
    if (ch === ',' && !inQuotes) {
      out.push(cur)
      cur = ''
      continue
    }
    cur += ch
  }
  out.push(cur)
  return out.map((c) => c.trim())
}

function inferTargetType(value) {
  const v = String(value || '').trim()
  if (!v) return null
  if (v.includes('/')) return 'cidr'
  if (/\s*-\s*/.test(v) && /\d/.test(v)) return 'range'
  return 'ip'
}

function normalizeTargetValue(type, value) {
  const v = String(value || '').trim()
  if (type !== 'range') return v
  const parts = v.split(/\s*-\s*/)
  if (parts.length === 2) return `${parts[0].trim()} - ${parts[1].trim()}`
  return v
}

export function csvRowsToScheduleTargets(rows, credentialUuid) {
  const cred = credentialUuid
  return rows
    .map((row) => {
      const type = inferTargetType(row.value)
      if (!type) return null
      const value = normalizeTargetValue(type, row.value)
      return {
        type,
        value,
        label: String(row.label || '').trim() || value,
        credential_uuid: cred,
      }
    })
    .filter(Boolean)
}

/** Parse discovery targets CSV (`value`, `label` columns). */
export async function parseDiscoveryTargetsCsv(file) {
  if (!(file instanceof File)) {
    throw new Error('Upload a valid CSV file')
  }
  const text = await file.text()
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  if (lines.length < 2) {
    throw new Error('CSV must include a header row and at least one target')
  }

  const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase())
  const valueIdx = header.indexOf('value')
  const labelIdx = header.indexOf('label')
  if (valueIdx === -1) {
    throw new Error('CSV must include a "value" column')
  }

  const rows = []
  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i])
    const value = cols[valueIdx]
    if (!value) continue
    const targetErr = validateDiscoveryTargetValue(value)
    if (targetErr) {
      throw new Error(`Row ${i + 1}: ${targetErr}`)
    }
    rows.push({
      value,
      label: labelIdx >= 0 ? cols[labelIdx] : '',
    })
  }

  if (!rows.length) {
    throw new Error('No valid targets found in CSV')
  }
  return rows
}