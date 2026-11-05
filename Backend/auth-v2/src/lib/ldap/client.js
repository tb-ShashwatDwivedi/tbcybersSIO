import fs from 'fs';
import { Client } from 'ldapts';
import { AppError } from '../app-error.js';
import { normalizeProviderTls } from './normalize-tls.js';

function ldapErrorDetail(err) {
  const parts = [];
  if (err?.lde_message) parts.push(String(err.lde_message));
  else if (err?.message) parts.push(String(err.message));
  if (err?.code != null) parts.push(`code=${err.code}`);
  if (err?.lde_dn) parts.push(`dn=${err.lde_dn}`);
  const detail = parts.join('; ').slice(0, 240);
  return detail || 'bind or search failed';
}

/**
 * Create configured ldapts Client for a provider config.
 */
export function createLdapClient(provider) {
  const tlsOptions = {};
  if (provider.url.startsWith('ldaps:')) {
    tlsOptions.rejectUnauthorized = true;
    if (provider.caFile) {
      tlsOptions.ca = fs.readFileSync(provider.caFile);
    }
  }

  return new Client({
    url: provider.url,
    timeout: provider.connectTimeoutMs || 10000,
    connectTimeout: provider.connectTimeoutMs || 10000,
    tlsOptions: Object.keys(tlsOptions).length ? tlsOptions : undefined,
  });
}

export async function withServiceBind(provider, fn) {
  const client = createLdapClient(provider);
  const tls = normalizeProviderTls(provider.url, provider.tls);
  try {
    if (tls === 'starttls') {
      await client.startTLS(
        provider.caFile
          ? { ca: fs.readFileSync(provider.caFile), rejectUnauthorized: true }
          : { rejectUnauthorized: true }
      );
    }
    await client.bind(provider.bindDN, provider.bindPassword);
    return await fn(client);
  } catch (err) {
    if (err instanceof AppError) throw err;
    const code = err.code || err.name;
    if (code === 'ECONNREFUSED' || code === 'ETIMEDOUT' || code === 'ENOTFOUND') {
      throw new AppError('Directory service unavailable', 503, 'LDAP_UNAVAILABLE');
    }
    throw new AppError(`Directory authentication failed: ${ldapErrorDetail(err)}`, 503, 'LDAP_ERROR');
  } finally {
    try {
      await client.unbind();
    } catch {
      /* ignore */
    }
  }
}
