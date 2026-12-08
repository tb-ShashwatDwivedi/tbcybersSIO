/** Intent: parse canonical permission_key into catalog product/resource/action parts. */
export function parsePermissionKey(permissionKey) {
  const key = String(permissionKey ?? '').trim().toLowerCase();
  const parts = key.split('.').filter(Boolean);
  if (parts.length < 3) {
    throw new Error(`Invalid permission key (need product.resource.action): ${permissionKey}`);
  }
  const actionCode = parts[parts.length - 1];
  if (!/^[a-z][a-z0-9_]{0,99}$/.test(actionCode)) {
    throw new Error(`Invalid action in permission key: ${permissionKey}`);
  }
  const productCode = parts[0];
  const resourceCode = parts.slice(1, -1).join('_');
  if (!resourceCode) {
    throw new Error(`Invalid permission key (missing resource): ${permissionKey}`);
  }
  return { productCode, resourceCode, actionCode, permissionKey: key };
}