import { resolveExportColumns, toAuditCsv, toAuditPdf } from '../lib/audit-export.js';

describe('audit export', () => {
  const row = {
    event_type: '=HYPERLINK("http://evil")',
    message: 'User created',
    tenant_name: 'Acme',
    occurred_at: '2026-11-20T10:00:00.000Z',
  };

  test('keeps only requested columns and neutralizes formula cells', () => {
    const keys = resolveExportColumns('message,event_type');
    const csv = toAuditCsv(keys, [row]);
    expect(csv.startsWith('\uFEFFMessage,Event type')).toBe(true);
    expect(csv).toContain('User created');
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(csv).not.toContain('Acme');
  });

  test('rejects an unknown column', () => {
    expect(() => resolveExportColumns('event_type,nope')).toThrow('Unknown columns: nope');
  });

  test('pdf contains the selected header and omits the rest', () => {
    const pdf = toAuditPdf(resolveExportColumns('tenant_name'), [row]).toString('latin1');
    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf).toContain('Tenant name');
    expect(pdf).toContain('Acme');
    expect(pdf).not.toContain('Event type');
  });
});
