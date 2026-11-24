/** tbPAM identity tracking + retry queue; bootstrap rows for existing users. */
export const statements = [
  `CREATE TABLE IF NOT EXISTS cybersio."tbpam_identities" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "tenant_id" uuid NOT NULL,
    "user_id" uuid NOT NULL,
    "pam_username" varchar(255) NOT NULL,
    "sync_status" varchar(32) NOT NULL DEFAULT 'pending',
    "last_token_at" timestamptz,
    "last_upsert_at" timestamptz,
    "last_error" text,
    "created_at" timestamptz NOT NULL DEFAULT now(),
    "updated_at" timestamptz NOT NULL DEFAULT now(),
    UNIQUE ("tenant_id", "user_id")
  )`,
  `CREATE INDEX IF NOT EXISTS tbpam_identities_sync_status_idx ON cybersio."tbpam_identities" ("sync_status")`,
  `CREATE TABLE IF NOT EXISTS cybersio."tbpam_sync_queue" (
    "id" bigserial PRIMARY KEY,
    "action" varchar(64) NOT NULL,
    "payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
    "attempt_count" int NOT NULL DEFAULT 0,
    "next_attempt_at" timestamptz NOT NULL DEFAULT now(),
    "status" varchar(32) NOT NULL DEFAULT 'pending',
    "last_error" text,
    "created_at" timestamptz NOT NULL DEFAULT now(),
    "updated_at" timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS tbpam_sync_queue_status_next_idx
    ON cybersio."tbpam_sync_queue" ("status", "next_attempt_at")`,
  `INSERT INTO cybersio."tbpam_identities" (tenant_id, user_id, pam_username, sync_status)
   SELECT u.tenant_id, u.id,
          COALESCE(NULLIF(trim(u.username), ''), split_part(u.email, '@', 1)),
          'pending'
   FROM cybersio."users" u
   WHERE u.deleted_at IS NULL AND u.status = 'active'
   ON CONFLICT (tenant_id, user_id) DO NOTHING`,
];
