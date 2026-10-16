import fs from 'fs';
import { Client } from 'ldapts';
import { AppError } from '../app-error.js';

/**
 * Create configured ldapts Client for a provider config.
 */
export function createLdapClient(provider) {
  const tlsOptions = {};
  if (provider.tls === 'ldaps' || provider.url.startsWith('ldaps:')) {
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
  try {
    if (provider.tls === 'starttls') {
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
    throw new AppError('Directory authentication failed', 503, 'LDAP_ERROR');
  } finally {
    try {
      await client.unbind();
    } catch {
      /* ignore */
    }
  }
}
