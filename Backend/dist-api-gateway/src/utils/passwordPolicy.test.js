const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  isPasswordComplexityValid,
  validatePasswordComplexity,
  PASSWORD_COMPLEXITY_MESSAGE,
} = require('./passwordPolicy');

test('accepts passwords that meet complexity rules', () => {
  assert.equal(isPasswordComplexityValid('StrongPass123!'), true);
});

test('rejects short or missing character classes', () => {
  assert.equal(isPasswordComplexityValid('Short1!'), false);
  assert.equal(isPasswordComplexityValid('longpassword1!'), false);
  assert.equal(validatePasswordComplexity('Short1!'), PASSWORD_COMPLEXITY_MESSAGE);
});

test('rejects passwords containing whitespace', () => {
  assert.equal(isPasswordComplexityValid('Prashant@12   '), false);
  assert.equal(validatePasswordComplexity('Prashant@12   '), 'Password must not contain spaces');
});

test('rejects passwords longer than 64 characters', () => {
  const longPass = `Aa1!${'x'.repeat(61)}`;
  assert.equal(longPass.length, 65);
  assert.equal(isPasswordComplexityValid(longPass), false);
  assert.equal(validatePasswordComplexity(longPass), 'Password must not exceed 64 characters');
});
