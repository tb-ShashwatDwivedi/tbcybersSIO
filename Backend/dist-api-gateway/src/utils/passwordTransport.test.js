const { test } = require('node:test');
const assert = require('node:assert/strict');
const { decryptTransportPassword } = require('./passwordTransport');

test('decrypts CryptoJS AES-128-CBC base64 ciphertext', () => {
  // Cipher for "TestPass1!" with default key/iv (from shared-lib encrypt_Password)
  const cipher = 'Mnz4rhtPdneNQj3SMhwodw==';
  assert.equal(decryptTransportPassword(cipher), 'TestPass1!');
});
