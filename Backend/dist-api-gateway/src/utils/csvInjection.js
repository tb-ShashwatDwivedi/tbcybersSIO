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

module.exports = {
  isCsvExportFormulaRisk,
  escapeCsvCell,
  formatCsvRow,
};
