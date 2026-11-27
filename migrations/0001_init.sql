-- Migration 0001: initial schema (spec 0001, §4).
-- Never edit this file after it has been applied; add a new migration instead.

CREATE TABLE sheets (
  id            TEXT PRIMARY KEY,
  title         TEXT NOT NULL,
  search_text   TEXT NOT NULL,        -- lowercased, accent-stripped title + tags
  r2_key        TEXT NOT NULL UNIQUE, -- sheets/<id>/<fileVersion>.pdf
  file_version  INTEGER NOT NULL DEFAULT 1,
  size_bytes    INTEGER NOT NULL,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE sheet_tags (
  sheet_id TEXT NOT NULL REFERENCES sheets(id) ON DELETE CASCADE,
  tag      TEXT NOT NULL,             -- normalized display form, e.g. "comunhão"
  PRIMARY KEY (sheet_id, tag)
);
CREATE INDEX idx_sheet_tags_tag ON sheet_tags(tag);

CREATE TABLE masses (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,          -- "1º Domingo do Advento"
  date        TEXT NOT NULL,          -- YYYY-MM-DD (local liturgical date)
  version     INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX idx_masses_date ON masses(date);

CREATE TABLE mass_sections (
  id        TEXT PRIMARY KEY,
  mass_id   TEXT NOT NULL REFERENCES masses(id) ON DELETE CASCADE,
  kind      TEXT NOT NULL,            -- see shared/sections.ts
  position  INTEGER NOT NULL,
  hidden    INTEGER NOT NULL DEFAULT 0,
  UNIQUE (mass_id, kind)
);

CREATE TABLE mass_items (
  id          TEXT PRIMARY KEY,
  section_id  TEXT NOT NULL REFERENCES mass_sections(id) ON DELETE CASCADE,
  sheet_id    TEXT NOT NULL REFERENCES sheets(id) ON DELETE RESTRICT,
  position    INTEGER NOT NULL,
  song_key    TEXT,                   -- "tom", e.g. "G", "Am", max 8 chars
  notes       TEXT                    -- max 280 chars
);
CREATE INDEX idx_mass_items_sheet ON mass_items(sheet_id);
