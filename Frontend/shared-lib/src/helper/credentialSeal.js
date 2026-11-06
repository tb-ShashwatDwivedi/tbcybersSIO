function bytesToB64(bytes) {
  const view = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes;
  let binary = '';
  for (let i = 0; i < view.length; i += 1) binary += String.fromCharCode(view[i]);
  return btoa(binary);
}

function b64ToBytes(b64) {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

/** RSA-OAEP wraps a one-time AES-GCM key. The request body then has enc, not the password. */
export async function encryptCredentialFields(spkiB64, fields) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('This page must be served over HTTPS to encrypt credentials');
  }
  const rsaKey = await crypto.subtle.importKey(
    'spki',
    b64ToBytes(spkiB64),
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt']
  );
  const aesKey = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt']
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    new TextEncoder().encode(JSON.stringify(fields))
  );
  const rawAes = await crypto.subtle.exportKey('raw', aesKey);
  const wrappedKey = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, rsaKey, rawAes);
  return {
    ek: bytesToB64(wrappedKey),
    iv: bytesToB64(iv),
    ct: bytesToB64(ciphertext),
  };
}
