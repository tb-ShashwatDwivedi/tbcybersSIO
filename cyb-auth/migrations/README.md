# Migrations

Run in order:

```bash
npm run migrate
```

| File | Scope |
|------|-------|
| `000_extensions.sql` | `pgcrypto` |
| `001_phase0_phase1_schema.sql` | Phase 0 + Phase 1 tables (13 tables) |

Rollback: drop and recreate `public` schema, then re-run.
