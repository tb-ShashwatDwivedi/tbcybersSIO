/** CSV export: neutralize spreadsheet formula injection at download time. */

const LEADING_WHITESPACE = /^[\s\u00A0\u1680\u2000-\u200B\u202F\u205F\u3000\uFEFF]*/;
const FORMULA_START = new Set(['=', '+', '-', '@', '\t', '\r', '|']);
const UNICODE_FORMULA_START = new Set(['\uFF1D', '\uFF0B', '\uFF0D', '\uFF20']);
const CONTROL_CHAR = /[\x00-\x08\x0B\x0C\x0E-\x1F]/;
const CSV_FIELD_TEXT_PREFIX = '\t';

function firstSignificantChar(str) {
  const lead = str.match(LEADING_WHITESPACE);
  const idx = lead ? lead[0].length : 0;
  return str.charAt(idx);
}

function isCsvExportFormulaRisk(value) {
  if (value == null || value === '') return false;
  const s = String(value);
  if (CONTROL_CHAR.test(s.charAt(0))) return true;
  const ch = firstSignificantChar(s);
  if (!ch) return false;
  if (FORMULA_START.has(ch)) return true;
  if (UNICODE_FORMULA_START.has(ch)) return true;
  return false;
}

function escapeCsvCell(value) {
  if (value == null) return '';
  const raw = String(value);
  const risky = isCsvExportFormulaRisk(raw);
  let s = raw;
  if (risky) {
    s = CSV_FIELD_TEXT_PREFIX + s.replace(/^[\t']+/, '');
  }
  if (risky || /[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function formatCsvRow(values) {
  return values.map((v) => escapeCsvCell(v)).join(',');
}

/** Parse one RFC 4180-style CSV line into cell strings. */
function parseCsvLine(line) {
  const cells = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (inQuotes) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cur += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      cells.push(cur);
      cur = '';
    } else {
      cur += c;
    }
  }
  cells.push(cur);
  return cells;
}

/** Re-escape every cell in a CSV document (proxied downloads, re-export). */
function sanitizeCsvBody(text) {
  if (text == null || text === '') return '';
  return String(text)
    .split(/\r?\n/)
    .map((line) => (line.length ? formatCsvRow(parseCsvLine(line)) : ''))
    .join('\n');
}

function shouldSanitizeProxiedCsv(req, proxyRes) {
  const url = req.originalUrl || req.url || '';
  if (/\/download\/csv/i.test(url)) return true;
  const ct = proxyRes?.headers?.['content-type'] || '';
  return /text\/csv/i.test(ct);
}

module.exports = {
  isCsvExportFormulaRisk,
  escapeCsvCell,
  formatCsvRow,
  parseCsvLine,
  sanitizeCsvBody,
  shouldSanitizeProxiedCsv,
};
