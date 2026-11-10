const {
  escapeCsvCell,
  formatCsvRow,
  isCsvExportFormulaRisk,
  parseCsvLine,
  sanitizeCsvBody,
  shouldSanitizeProxiedCsv,
} = require('./csvInjection');

describe('csvInjection', () => {
  test('detects formula-risk cells', () => {
    expect(isCsvExportFormulaRisk('=1+1')).toBe(true);
    expect(isCsvExportFormulaRisk('  @sum')).toBe(true);
    expect(isCsvExportFormulaRisk('safe-name')).toBe(false);
  });

  test('escapeCsvCell tab-prefixes formulas for Excel', () => {
    expect(escapeCsvCell('=2+3')).toBe('"\t=2+3"');
    expect(escapeCsvCell('+cmd')).toBe('"\t+cmd"');
    expect(escapeCsvCell('plain')).toBe('plain');
    expect(escapeCsvCell('a,b')).toBe('"a,b"');
  });

  test('formatCsvRow escapes each column', () => {
    expect(formatCsvRow(['Name', '=evil', 'ok'])).toBe('Name,"\t=evil",ok');
  });

  test('parseCsvLine handles quotes and commas', () => {
    expect(parseCsvLine('a,"b,c",=x')).toEqual(['a', 'b,c', '=x']);
  });

  test('sanitizeCsvBody neutralizes every cell', () => {
    const raw = 'user,summary\nalice,=cmd|\'calc\'!A0\nbob,normal';
    const out = sanitizeCsvBody(raw);
    expect(out).toContain('"\t=cmd');
    expect(out).toContain('bob,normal');
  });

  test('shouldSanitizeProxiedCsv matches download paths and csv content-type', () => {
    expect(
      shouldSanitizeProxiedCsv({ originalUrl: '/tbsiem/download/csv' }, {})
    ).toBe(true);
    expect(
      shouldSanitizeProxiedCsv({ url: '/foo' }, { headers: { 'content-type': 'text/csv' } })
    ).toBe(true);
    expect(shouldSanitizeProxiedCsv({ url: '/foo.json' }, { headers: {} })).toBe(false);
  });
});
