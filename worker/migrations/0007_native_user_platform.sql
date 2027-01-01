-- Native user platform: public media library, usable quiz activities and prayer requests.
-- Existing church, member and admin records are preserved.
PRAGMA foreign_keys=ON;

ALTER TABLE churches ADD COLUMN latitude REAL;
ALTER TABLE churches ADD COLUMN longitude REAL;

ALTER TABLE quizzes ADD COLUMN activity_type TEXT NOT NULL DEFAULT 'MCQ';
ALTER TABLE quizzes ADD COLUMN question_text TEXT;
ALTER TABLE quizzes ADD COLUMN answer_options TEXT;
ALTER TABLE quizzes ADD COLUMN correct_answer TEXT;
ALTER TABLE quizzes ADD COLUMN game_style TEXT;

CREATE TABLE IF NOT EXISTS media_library (
  id TEXT PRIMARY KEY,
  church_id TEXT REFERENCES churches(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  media_type TEXT NOT NULL CHECK(media_type IN ('AUDIOBOOK','VIDEO')),
  description TEXT,
  author TEXT,
  language TEXT NOT NULL DEFAULT 'Telugu',
  cover_image_url TEXT,
  media_url TEXT,
  external_url TEXT,
  duration_seconds INTEGER,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','PUBLISHED','ARCHIVED')),
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_media_library_public
ON media_library(media_type,status,church_id,created_at DESC);

CREATE TABLE IF NOT EXISTS prayer_requests (
  id TEXT PRIMARY KEY,
  church_id TEXT NOT NULL REFERENCES churches(id) ON DELETE CASCADE,
  display_name TEXT,
  request_text TEXT NOT NULL,
  is_private INTEGER NOT NULL DEFAULT 1 CHECK(is_private IN (0,1)),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','ARCHIVED')),
  review_note TEXT,
  requester_hash TEXT,
  reviewed_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_prayer_requests_church_status
ON prayer_requests(church_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_prayer_requests_requester
ON prayer_requests(requester_hash,created_at DESC);

CREATE TABLE IF NOT EXISTS quiz_attempts (
  id TEXT PRIMARY KEY,
  quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  church_id TEXT REFERENCES churches(id) ON DELETE SET NULL,
  participant_name TEXT,
  answer_text TEXT NOT NULL,
  is_correct INTEGER NOT NULL CHECK(is_correct IN (0,1)),
  requester_hash TEXT,
  submitted_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_quiz
ON quiz_attempts(quiz_id,submitted_at DESC);
