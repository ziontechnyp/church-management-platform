-- Zion member accounts, offline Bible, multi-question quizzes and UPI handoff.
-- Existing admin users/sessions and existing church/member records remain separate and unchanged.

CREATE TABLE IF NOT EXISTS app_users (
  id TEXT PRIMARY KEY,
  church_id TEXT NOT NULL REFERENCES churches(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  phone TEXT,
  password_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','SUSPENDED')),
  created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_login_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_app_users_church ON app_users(church_id,status);
CREATE TABLE IF NOT EXISTS app_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_seen_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_app_sessions_user ON app_sessions(user_id,expires_at);
CREATE TABLE IF NOT EXISTS app_auth_attempts (
  id TEXT PRIMARY KEY,
  email_hash TEXT NOT NULL,
  requester_hash TEXT,
  succeeded INTEGER NOT NULL DEFAULT 0 CHECK(succeeded IN (0,1)),
  created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_app_auth_attempts_email ON app_auth_attempts(email_hash,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_auth_attempts_ip ON app_auth_attempts(requester_hash,created_at DESC);

CREATE TABLE IF NOT EXISTS bible_translations (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  language TEXT NOT NULL,
  license_name TEXT NOT NULL,
  license_url TEXT,
  copyright_notice TEXT,
  offline_download_allowed INTEGER NOT NULL DEFAULT 0 CHECK(offline_download_allowed IN (0,1)),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','PUBLISHED','ARCHIVED')),
  created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS bible_books (
  id TEXT PRIMARY KEY,
  translation_id TEXT NOT NULL REFERENCES bible_translations(id) ON DELETE CASCADE,
  book_order INTEGER NOT NULL,
  name TEXT NOT NULL,
  abbreviation TEXT,
  chapter_count INTEGER NOT NULL DEFAULT 1,
  UNIQUE(translation_id,book_order),
  UNIQUE(translation_id,name)
);
CREATE INDEX IF NOT EXISTS idx_bible_books_translation ON bible_books(translation_id,book_order);
CREATE TABLE IF NOT EXISTS bible_verses (
  id TEXT PRIMARY KEY,
  translation_id TEXT NOT NULL REFERENCES bible_translations(id) ON DELETE CASCADE,
  book_id TEXT NOT NULL REFERENCES bible_books(id) ON DELETE CASCADE,
  chapter_number INTEGER NOT NULL CHECK(chapter_number>0),
  verse_number INTEGER NOT NULL CHECK(verse_number>0),
  verse_text TEXT NOT NULL,
  UNIQUE(book_id,chapter_number,verse_number)
);
CREATE INDEX IF NOT EXISTS idx_bible_verses_chapter ON bible_verses(translation_id,book_id,chapter_number,verse_number);

CREATE TABLE IF NOT EXISTS quiz_questions (
  id TEXT PRIMARY KEY,
  quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  question_text TEXT NOT NULL,
  question_type TEXT NOT NULL DEFAULT 'MCQ' CHECK(question_type IN ('MCQ','TRUE_FALSE','TEXT')),
  answer_options TEXT NOT NULL DEFAULT '[]',
  correct_answer TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 1 CHECK(points BETWEEN 1 AND 100),
  explanation TEXT,
  created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(quiz_id,position)
);
CREATE INDEX IF NOT EXISTS idx_quiz_questions_quiz ON quiz_questions(quiz_id,position);
CREATE TABLE IF NOT EXISTS quiz_submissions (
  id TEXT PRIMARY KEY,
  quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  church_id TEXT REFERENCES churches(id) ON DELETE SET NULL,
  app_user_id TEXT REFERENCES app_users(id) ON DELETE SET NULL,
  participant_name TEXT,
  score INTEGER NOT NULL DEFAULT 0,
  max_score INTEGER NOT NULL DEFAULT 0,
  requester_hash TEXT,
  submitted_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_quiz_submissions_rate ON quiz_submissions(quiz_id,requester_hash,submitted_at DESC);
CREATE TABLE IF NOT EXISTS quiz_submission_answers (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES quiz_submissions(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES quiz_questions(id) ON DELETE CASCADE,
  answer_text TEXT NOT NULL,
  is_correct INTEGER NOT NULL CHECK(is_correct IN (0,1)),
  points_awarded INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_quiz_submission_answers_submission ON quiz_submission_answers(submission_id);

CREATE TABLE IF NOT EXISTS donation_settings (
  id TEXT PRIMARY KEY,
  church_id TEXT NOT NULL UNIQUE REFERENCES churches(id) ON DELETE CASCADE,
  upi_vpa TEXT NOT NULL,
  payee_name TEXT NOT NULL,
  donation_note TEXT NOT NULL DEFAULT 'Donation to Zion Gospel Ministries',
  suggested_amounts_json TEXT NOT NULL DEFAULT '[100,200,500,1000]',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','INACTIVE')),
  created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_by TEXT REFERENCES users(id),
  updated_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
