import {
  escapeCsvCell,
  formatCsvRow,
  isCsvExportFormulaRisk,
} from '../csvInjection';

describe('csvInjection (shared-lib)', () => {
  test('flags spreadsheet formula prefixes', () => {
    expect(isCsvExportFormulaRisk('=HYPERLINK("http://evil")')).toBe(true);
    expect(isCsvExportFormulaRisk('label')).toBe(false);
  });

  test('escapeCsvCell matches gateway behavior', () => {
    expect(escapeCsvCell('=2+3')).toBe('"\t=2+3"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
  });

  test('formatCsvRow protects grid export rows', () => {
    expect(formatCsvRow(['Col1', '+oops', 'fine'])).toBe('Col1,"\t+oops",fine');
  });
});
