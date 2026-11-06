import { decryptTransportField } from '../lib/password-transport.js';
import { parseCorsOrigins } from '../lib/cors-origins.js';

test('decrypts the same ciphertext the login page sends', () => {
  expect(decryptTransportField('Mnz4rhtPdneNQj3SMhwodw==')).toBe('TestPass1!');
});

test('cors allowlist ignores a wildcard', () => {
  expect(parseCorsOrigins('https://ui.example, *')).toEqual(['https://ui.example']);
  expect(parseCorsOrigins('*')).toEqual(['http://localhost:5173']);
});
