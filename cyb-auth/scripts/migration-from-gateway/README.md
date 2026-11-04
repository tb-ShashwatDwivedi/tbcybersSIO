# Gateway → cyb-auth data migration

One-off scripts for cutover from `dist-api-gateway` user/role tables.

| Script | Maps |
|--------|------|
| `users.js` | `users` + `user_credentials` → `users` + `user_credentials` with `tenant_id = default` |
| `roles-mapping.md` | Gateway `roles` INT ids → new UUID `roles` names |

Run after `npm run migrate` and `npm run seed`.
