import { ValidationError } from './app-error.js';

/** Column key -> CSV/PDF header. Order is the default export order. */
export const AUDIT_EXPORT_COLUMNS = {
  id: 'ID',
  tenant_id: 'Tenant ID',
  tenant_name: 'Tenant name',
  event_type: 'Event type',
  message: 'Message',
  actor_user_id: 'Actor user ID',
  actor_username: 'Actor username',
  actor_display_name: 'Actor display name',
  actor_ip: 'Actor IP',
  target_user_id: 'Target user ID',
  target_user_username: 'Target username',
  target_user_display_name: 'Target display name',
  target_role_id: 'Target role ID',
  target_role_name: 'Target role name',
  target_policy_id: 'Target policy ID',
  target_policy_name: 'Target policy name',
  policy_matched_id: 'Matched policy ID',
  policy_matched_name: 'Matched policy name',
  product_code: 'Product code',
  product_name: 'Product name',
  resource_code: 'Resource',
  resource_instance_id: 'Resource instance ID',
  action_code: 'Action',
  permission_key: 'Permission',
  decision: 'Decision',
  reason: 'Reason',
  context_snapshot: 'Context',
  occurred_at: 'Occurred at',
};

export const AUDIT_EXPORT_COLUMN_KEYS = Object.keys(AUDIT_EXPORT_COLUMNS);

// shortcut: 5000 newest rows, raise when a caller needs the full history
export const AUDIT_EXPORT_MAX_ROWS = 5000;

export function resolveExportColumns(raw) {
  if (raw == null || raw === '') return AUDIT_EXPORT_COLUMN_KEYS;
  const parts = Array.isArray(raw) ? raw.flatMap((part) => String(part).split(',')) : String(raw).split(',');
  const keys = [];
  const seen = new Set();
  const unknown = [];
  for (const part of parts) {
    const key = part.trim();
    if (!key || seen.has(key)) continue;
    if (!AUDIT_EXPORT_COLUMNS[key]) unknown.push(key);
    else {
      seen.add(key);
      keys.push(key);
    }
  }
  if (unknown.length) throw new ValidationError(`Unknown columns: ${unknown.join(', ')}`);
  if (!keys.length) throw new ValidationError('columns must list at least one column');
  return keys;
}

function cellText(value) {
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function csvCell(value) {
  let text = cellText(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toAuditCsv(keys, rows) {
  const header = keys.map((key) => csvCell(AUDIT_EXPORT_COLUMNS[key])).join(',');
  const lines = rows.map((row) => keys.map((key) => csvCell(row[key])).join(','));
  return `\uFEFF${[header, ...lines].join('\r\n')}\r\n`;
}

function pdfEscape(text) {
  return cellText(text)
    .replace(/[^\x20-\x7E]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function fit(text, width) {
  const clean = cellText(text).replace(/[^\x20-\x7E]/g, '?');
  if (clean.length <= width) return clean.padEnd(width);
  return clean.slice(0, width);
}

function pageContent(lines) {
  const ops = ['BT', '/F1 8 Tf', '36 576 Td', '11 TL'];
  lines.forEach((line, index) => {
    const shown = `(${pdfEscape(line)}) Tj`;
    ops.push(index === 0 ? shown : `T* ${shown}`);
  });
  ops.push('ET');
  return ops.join('\n');
}

function buildPdf(pageStreams) {
  const pageIds = [];
  const contentIds = [];
  let next = 4;
  for (let i = 0; i < pageStreams.length; i += 1) {
    pageIds.push(next);
    contentIds.push(next + 1);
    next += 2;
  }
  const objects = new Map();
  objects.set(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objects.set(
    2,
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`
  );
  objects.set(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  pageStreams.forEach((body, index) => {
    objects.set(
      pageIds[index],
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 792 612] /Contents ${contentIds[index]} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`
    );
    objects.set(contentIds[index], `<< /Length ${Buffer.byteLength(body)} >>\nstream\n${body}\nendstream`);
  });

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let id = 1; id < next; id += 1) {
    offsets[id] = Buffer.byteLength(pdf);
    pdf += `${id} 0 obj\n${objects.get(id)}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${next}\n0000000000 65535 f \n`;
  for (let id = 1; id < next; id += 1) {
    pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${next} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
}

export function toAuditPdf(keys, rows) {
  const width = Math.max(8, Math.floor(150 / keys.length));
  const header = keys.map((key) => fit(AUDIT_EXPORT_COLUMNS[key], width)).join(' ');
  const lines = [header, ...rows.map((row) => keys.map((key) => fit(row[key], width)).join(' '))];
  const perPage = 48;
  const pages = [];
  for (let i = 0; i < lines.length; i += perPage) pages.push(pageContent(lines.slice(i, i + perPage)));
  if (!pages.length) pages.push(pageContent([header]));
  return buildPdf(pages);
}
