const { assertUsernameAllowed, containsEmoji } = require('./usernamePolicy');
const { escapeCsvCell } = require('./csvInjection');

describe('usernamePolicy', () => {
  it('rejects emoji', () => {
    expect(containsEmoji('user😀')).toBe(true);
    expect(() => assertUsernameAllowed('user😀')).toThrow(/emoji/i);
    expect(() => assertUsernameAllowed('🔥admin')).toThrow(/emoji/i);
  });

  it('rejects formula and listed special characters', () => {
    ['=2+3', 'user+name', 'a(b)', 'a,b'].forEach((name) => {
      expect(() => assertUsernameAllowed(name)).toThrow(/invalid characters/i);
    });
  });

  it('allows safe usernames', () => {
    expect(assertUsernameAllowed('himanshu.verma')).toBe('himanshu.verma');
    expect(assertUsernameAllowed('admin@corp')).toBe('admin@corp');
  });
});

describe('csvInjection escapeCsvCell', () => {
  it('quotes and tab-prefixes formula values for Excel', () => {
    expect(escapeCsvCell('=2+3')).toBe('"\t=2+3"');
  });
});
