-- Migration 0002: accounts and per-user data (spec 0002, §5.1).
-- Never edit this file after it has been applied; add a new migration instead.

CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,   -- lowercased, trimmed
  display_name  TEXT NOT NULL,
  password_hash TEXT NOT NULL,          -- "pbkdf2-sha256$<iterations>$<salt b64>$<hash b64>"
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

-- Placeholder owner for rows created before accounts existed. It can never log in
-- ("!" is not a valid hash). README §"Claim legacy data" moves its rows to a real account.
INSERT INTO users (id, email, display_name, password_hash, created_at, updated_at)
VALUES ('legacy', 'legacy@invalid', 'Dados anteriores', '!', '2026-11-27T00:00:00.000Z', '2026-11-27T00:00:00.000Z');

CREATE TABLE sessions (
  id_hash      TEXT PRIMARY KEY,        -- SHA-256 (hex) of the cookie token; the token is never stored
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   TEXT NOT NULL,
  expires_at   TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  user_agent   TEXT
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE auth_attempts (            -- rate limiting (spec 0002, §5.4)
  key TEXT NOT NULL,                    -- "login-email:<email>", "login-ip:<ip>", "signup-ip:<ip>"
  at  TEXT NOT NULL
);
CREATE INDEX idx_auth_attempts_key_at ON auth_attempts(key, at);

-- Ownership. SQLite cannot add a REFERENCES column with a non-NULL default, and a
-- table rebuild would cascade-delete Mass sections, so the relation is enforced by
-- the triggers below instead of a declared foreign key.
ALTER TABLE sheets ADD COLUMN owner_id TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE masses ADD COLUMN owner_id TEXT NOT NULL DEFAULT 'legacy';
CREATE INDEX idx_sheets_owner_title ON sheets(owner_id, title);
CREATE INDEX idx_masses_owner_date ON masses(owner_id, date);

CREATE TRIGGER sheets_owner_exists BEFORE INSERT ON sheets
WHEN NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.owner_id)
BEGIN SELECT RAISE(ABORT, 'UNKNOWN_OWNER'); END;

CREATE TRIGGER masses_owner_exists BEFORE INSERT ON masses
WHEN NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.owner_id)
BEGIN SELECT RAISE(ABORT, 'UNKNOWN_OWNER'); END;

-- Deleting a user deletes their data (Masses first: their items RESTRICT sheet deletes).
CREATE TRIGGER users_delete_data AFTER DELETE ON users
BEGIN
  DELETE FROM masses WHERE owner_id = OLD.id;
  DELETE FROM sheets WHERE owner_id = OLD.id;
END;

-- Defense in depth: a Mass can only reference its owner's sheets.
CREATE TRIGGER mass_items_same_owner BEFORE INSERT ON mass_items
WHEN (SELECT owner_id FROM sheets WHERE id = NEW.sheet_id) IS NOT
     (SELECT m.owner_id FROM mass_sections s JOIN masses m ON m.id = s.mass_id WHERE s.id = NEW.section_id)
BEGIN SELECT RAISE(ABORT, 'OWNER_MISMATCH'); END;
