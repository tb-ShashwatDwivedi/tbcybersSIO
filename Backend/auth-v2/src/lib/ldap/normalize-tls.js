/**
 * Align TLS mode with URL scheme (plain ldap://389 → none or starttls, not ldaps).
 */
export function normalizeProviderTls(url, tls) {
  const mode = String(tls || 'none').toLowerCase();
  const isLdapsUrl = String(url || '').trim().toLowerCase().startsWith('ldaps:');
  if (isLdapsUrl) return 'ldaps';
  if (mode === 'ldaps') return 'none';
  return mode === 'starttls' ? 'starttls' : 'none';
}
