/** Permissions removed from permission-catalog.js. Append the next dropped key to this list. */
const REMOVED_PERMISSION_KEYS = ['cybersio.report.create', 'cybersio.notification.send'];

const keyList = REMOVED_PERMISSION_KEYS.map((key) => `'${key}'`).join(', ');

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
