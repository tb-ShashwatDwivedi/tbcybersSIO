import { withServiceBind } from './client.js';

/**
 * Bind with service account and read search base (scope base).
 */
export async function testLdapConnection(provider) {
  const started = Date.now();
  await withServiceBind(provider, async (client) => {
    await client.search(provider.searchBase, {
      scope: 'base',
      filter: '(objectClass=*)',
      attributes: ['dn'],
      sizeLimit: 1,
    });
  });
  return {
    ok: true,
    latencyMs: Date.now() - started,
    message: 'Bind succeeded and search base is reachable.',
  };
}
