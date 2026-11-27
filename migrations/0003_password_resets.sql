-- Migration 0003: password reset by email (spec 0002, §5.7).
-- Never edit this file after it has been applied; add a new migration instead.

CREATE TABLE password_resets (
  token_hash TEXT PRIMARY KEY,          -- SHA-256 (hex) of the emailed token; the token is never stored
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL              -- 1 hour after created_at; single use (row deleted when used)
);
CREATE INDEX idx_password_resets_user ON password_resets(user_id);
