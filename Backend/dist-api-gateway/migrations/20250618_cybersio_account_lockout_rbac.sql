-- Account lockout RBAC fields (local users)
BEGIN;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS account_lock_type VARCHAR(20),
  ADD COLUMN IF NOT EXISTS failed_login_window_started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS password_expired BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS external_directory_blocked BOOLEAN DEFAULT false;

COMMIT;
