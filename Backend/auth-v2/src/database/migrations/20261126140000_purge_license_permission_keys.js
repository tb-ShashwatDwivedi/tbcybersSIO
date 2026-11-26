/** License UI/API is role-gated (SUPER_ADMIN / TENANT_ADMIN), not cybersio.license.* catalog keys. */
export const statements = [
  `DELETE FROM cybersio."role_permissions" rp
   USING cybersio."permissions" p
   WHERE rp.permission_id = p.id
     AND (p.permission_key LIKE '%.license.%' OR p.permission_key LIKE '%.licenses.%')`,
  `DELETE FROM cybersio."api_route_permissions" arp
   USING cybersio."permissions" p
   WHERE arp.permission_id = p.id
     AND (p.permission_key LIKE '%.license.%' OR p.permission_key LIKE '%.licenses.%')`,
  `DELETE FROM cybersio."permissions" p
   WHERE p.permission_key LIKE '%.license.%' OR p.permission_key LIKE '%.licenses.%'`,
  `DELETE FROM cybersio."resources" r
   WHERE r.code IN ('license', 'licenses')
     AND NOT EXISTS (SELECT 1 FROM cybersio."permissions" p WHERE p.resource_id = r.id)`,
];