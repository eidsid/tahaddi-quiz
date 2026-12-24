-- Tahaddi Quiz Platform — Production PostgreSQL Schema (Phase 2+)
-- Designed for read-heavy scaling, strict integrity constraints, minimal PII, and server-side anti-cheat.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Categories
CREATE TABLE IF NOT EXISTS categories (
  id          TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9_-]+$'),
  name        TEXT NOT NULL,
  short_name  TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon        TEXT NOT NULL DEFAULT 'Compass',
  accent      TEXT NOT NULL DEFAULT '#0ea5a8',
  sort_order  INT  NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Questions (single source of truth; cached at Edge/CDN in static packs)
CREATE TABLE IF NOT EXISTS questions (
  id             TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9_-]+$'),
  category_id    TEXT NOT NULL REFERENCES categories(id) ON UPDATE CASCADE,
  difficulty     TEXT NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
  body           TEXT NOT NULL CHECK (char_length(body) BETWEEN 6 AND 260),
  option_0       TEXT NOT NULL,
  option_1       TEXT NOT NULL,
  option_2       TEXT NOT NULL,
  option_3       TEXT NOT NULL,
  correct_index  SMALLINT NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
  explanation    TEXT NOT NULL CHECK (char_length(explanation) BETWEEN 6 AND 320),
  hint           TEXT,
  source_note    TEXT,
  status         TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'reviewed', 'published', 'archived')),
  times_served   BIGINT NOT NULL DEFAULT 0,
  times_correct  BIGINT NOT NULL DEFAULT 0,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_questions_pack
  ON questions (category_id, difficulty)
  WHERE status = 'published';

-- 3. Scheduled Daily Question
CREATE TABLE IF NOT EXISTS daily_questions (
  day_key      DATE PRIMARY KEY,
  question_id  TEXT NOT NULL REFERENCES questions(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Minimal-PII Player Profiles (optional Google sign-in sync in Phase 2)
CREATE TABLE IF NOT EXISTS player_profiles (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_subject    TEXT UNIQUE,                 -- external OAuth sub (nullable for anonymous sync)
  display_alias   TEXT NOT NULL CHECK (char_length(display_alias) BETWEEN 2 AND 32),
  avatar_key      TEXT NOT NULL DEFAULT 'default',
  coins           INT  NOT NULL DEFAULT 20 CHECK (coins >= 0),
  xp              INT  NOT NULL DEFAULT 0  CHECK (xp >= 0),
  games_played    INT  NOT NULL DEFAULT 0  CHECK (games_played >= 0),
  total_correct   INT  NOT NULL DEFAULT 0  CHECK (total_correct >= 0),
  streak          INT  NOT NULL DEFAULT 0  CHECK (streak >= 0),
  last_played_on  DATE,
  country_code    CHAR(2),
  is_minor_safe   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Authoritative Competitive / Challenge Sessions
CREATE TABLE IF NOT EXISTS game_sessions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id        UUID REFERENCES player_profiles(id) ON DELETE SET NULL,
  mode             TEXT NOT NULL CHECK (mode IN ('timed', 'practice', 'survival', 'daily', 'mistakes', 'challenge')),
  question_ids     TEXT[] NOT NULL,
  correct_count    INT CHECK (correct_count >= 0),
  total_count      INT NOT NULL CHECK (total_count BETWEEN 1 AND 20),
  score_pct        SMALLINT CHECK (score_pct BETWEEN 0 AND 100),
  suspicious_flag  BOOLEAN NOT NULL DEFAULT FALSE,
  started_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at     TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_sessions_player_recent
  ON game_sessions (player_id, started_at DESC)
  WHERE player_id IS NOT NULL;

-- 6. Leaderboard Snapshot Table (refreshed periodically or via queue / Redis sorted sets)
CREATE TABLE IF NOT EXISTS leaderboard_entries (
  period_key    TEXT NOT NULL,                 -- e.g. '2026-W52' or 'all-time'
  player_id     UUID NOT NULL REFERENCES player_profiles(id) ON DELETE CASCADE,
  category_id   TEXT NOT NULL DEFAULT 'all',
  score_points  INT  NOT NULL CHECK (score_points >= 0),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (period_key, category_id, player_id)
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_rank
  ON leaderboard_entries (period_key, category_id, score_points DESC);

-- 7. Question Error Reports (zero raw IPs stored — salted hash only)
CREATE TABLE IF NOT EXISTS question_reports (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id    TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  reason         TEXT NOT NULL CHECK (reason IN ('wrong_answer', 'typo', 'unclear', 'duplicate', 'other')),
  note           TEXT CHECK (note IS NULL OR char_length(note) <= 400),
  reporter_hash  TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_open
  ON question_reports (status, created_at DESC);

-- 8. Admin Audit Log (immutable record of every editorial/system change)
CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id          BIGSERIAL PRIMARY KEY,
  actor_id    TEXT NOT NULL,
  action      TEXT NOT NULL,
  target_id   TEXT,
  metadata    JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row Level Security (strict default-deny; grant only through explicit policies / server role)
ALTER TABLE player_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_audit_logs ENABLE ROW LEVEL SECURITY;
