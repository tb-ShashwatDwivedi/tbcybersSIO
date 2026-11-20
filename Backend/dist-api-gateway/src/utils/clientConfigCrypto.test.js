const { test } = require('node:test');
const assert = require('node:assert/strict');
const { encryptClientConfigValue } = require('./clientConfigCrypto');

test('encryptClientConfigValue matches frontend config.json ciphertext', () => {
  const cipher = encryptClientConfigValue('https://192.168.0.33:3000');
  assert.equal(cipher, 'oYo66snzKmgOVYifHppYm6vOmiZKSlpt8wyd73aL6UU=');
});