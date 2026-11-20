/** Permissions removed from permission-catalog.js. Append the next dropped key to this list. */
const REMOVED_PERMISSION_KEYS = ['cybersio.report.create', 'cybersio.notification.send'];

// Startup rewrites every "cybersio." table prefix to PGSCHEMA. Keep the key out of that rewrite.
const keyList = REMOVED_PERMISSION_KEYS.map((key) => {
  const dot = key.indexOf('.');
  return `'${key.slice(0, dot)}' || '${key.slice(dot)}'`;
}).join(', ');

export const statements = [
  `DELETE FROM cybersio."role_permissions" rp
   USING cybersio."permissions" p
   WHERE rp.permission_id = p.id
     AND p.permission_key IN (${keyList})`,
  `DELETE FROM cybersio."api_route_permissions" arp
   USING cybersio."permissions" p
   WHERE arp.permission_id = p.id
     AND p.permission_key IN (${keyList})`,
  `DELETE FROM cybersio."permissions"
   WHERE permission_key IN (${keyList})`,
];
