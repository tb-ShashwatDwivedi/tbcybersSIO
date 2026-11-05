import { normalizeEmail, parseEmailForAuth, isValidEmailFormat } from '../lib/email.js';

describe('email', () => {
  test('normalizeEmail trims and lowercases', () => {
    expect(normalizeEmail('  Admin@Example.COM ')).toBe('admin@example.com');
  });

  test('parseEmailForAuth rejects invalid', () => {
    expect(parseEmailForAuth('not-an-email')).toBeNull();
    expect(parseEmailForAuth('')).toBeNull();
  });

  test('isValidEmailFormat accepts simple addresses', () => {
    expect(isValidEmailFormat('user@domain.co')).toBe(true);
  });
});
