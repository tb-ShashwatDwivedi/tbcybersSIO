import { decryptTransportField, openTransportBody } from '../lib/password-transport.js';
import { parseEmailForAuth } from '../lib/email.js';
import { parseCorsOrigins } from '../lib/cors-origins.js';

test('decrypts the same ciphertext the login page sends', () => {
  expect(decryptTransportField('Mnz4rhtPdneNQj3SMhwodw==')).toBe('TestPass1!');
});

test('login ciphertext is a valid email after decrypt', () => {
  const body = {
    email: 'eH+ZyrJKkbsvWKKxGvFj5s1fZmxg+dyZwN+pDfzRs24=',
    password: 'jKwe0BwzTk9dEwE2M/9OAQ==',
  };
  openTransportBody(body, ['email', 'password']);
  expect(parseEmailForAuth(body.email)).toBe('admin@cybersio.local');
  expect(body.password).toBe('ChangeMe123!');
});

test('cors allowlist ignores a wildcard', () => {
  expect(parseCorsOrigins('https://ui.example, *')).toEqual(['https://ui.example']);
  expect(parseCorsOrigins('*')).toEqual(['http://localhost:5173']);
});
