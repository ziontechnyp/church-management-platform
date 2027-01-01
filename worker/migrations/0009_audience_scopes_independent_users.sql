-- Audience scopes for Zion content and optional independent app users.
-- CHURCH = one named church; ALL = all church users; OTHERS = people using Zion without a church link.
PRAGMA foreign_keys=ON;

ALTER TABLE churches ADD COLUMN is_system INTEGER NOT NULL DEFAULT 0 CHECK(is_system IN (0,1));

INSERT INTO churches(id,name,code,country,is_active,is_system,created_by,updated_by)
SELECT '__zion_independent__','Independent Zion users','ZION-INDEPENDENT','India',1,1,id,id
FROM users WHERE is_active=1 ORDER BY created_at LIMIT 1
ON CONFLICT(id) DO NOTHING;

ALTER TABLE groups_data ADD COLUMN audience_scope TEXT NOT NULL DEFAULT 'CHURCH' CHECK(audience_scope IN ('CHURCH','ALL','OTHERS'));
ALTER TABLE events ADD COLUMN audience_scope TEXT NOT NULL DEFAULT 'CHURCH' CHECK(audience_scope IN ('CHURCH','ALL','OTHERS'));
ALTER TABLE songs ADD COLUMN audience_scope TEXT NOT NULL DEFAULT 'CHURCH' CHECK(audience_scope IN ('CHURCH','ALL','OTHERS'));
ALTER TABLE daily_verses ADD COLUMN audience_scope TEXT NOT NULL DEFAULT 'CHURCH' CHECK(audience_scope IN ('CHURCH','ALL','OTHERS'));
ALTER TABLE quizzes ADD COLUMN audience_scope TEXT NOT NULL DEFAULT 'CHURCH' CHECK(audience_scope IN ('CHURCH','ALL','OTHERS'));
ALTER TABLE media_library ADD COLUMN audience_scope TEXT NOT NULL DEFAULT 'CHURCH' CHECK(audience_scope IN ('CHURCH','ALL','OTHERS'));
ALTER TABLE prayer_requests ADD COLUMN audience_scope TEXT NOT NULL DEFAULT 'CHURCH' CHECK(audience_scope IN ('CHURCH','OTHERS'));
ALTER TABLE push_subscriptions ADD COLUMN audience_scope TEXT NOT NULL DEFAULT 'CHURCH' CHECK(audience_scope IN ('CHURCH','OTHERS'));

CREATE INDEX IF NOT EXISTS idx_content_groups_audience ON groups_data(audience_scope,church_id,is_active);
CREATE INDEX IF NOT EXISTS idx_content_events_audience ON events(audience_scope,church_id,status);
CREATE INDEX IF NOT EXISTS idx_content_songs_audience ON songs(audience_scope,church_id,status);
CREATE INDEX IF NOT EXISTS idx_content_verses_audience ON daily_verses(audience_scope,church_id,status);
CREATE INDEX IF NOT EXISTS idx_content_quizzes_audience ON quizzes(audience_scope,church_id,status);
CREATE INDEX IF NOT EXISTS idx_content_media_audience ON media_library(audience_scope,church_id,status);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_audience ON push_subscriptions(audience_scope,is_active);

-- Google Sheets-backed Events, Songs and Quotes keep their existing sheet columns.
-- Their audience selection is stored here, so no existing spreadsheet data is rewritten.
CREATE TABLE IF NOT EXISTS content_audiences (
  record_type TEXT NOT NULL CHECK(record_type IN ('events','songs','quotes')),
  record_id TEXT NOT NULL,
  audience_scope TEXT NOT NULL CHECK(audience_scope IN ('CHURCH','ALL','OTHERS')),
  anchor_church_id TEXT,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(record_type,record_id)
);
CREATE INDEX IF NOT EXISTS idx_content_audiences_scope ON content_audiences(record_type,audience_scope,anchor_church_id);
