-- Phase 3: server-side admin identity, scoped permissions and access requests.
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS admin_accounts(
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 role TEXT NOT NULL CHECK(role IN('SMALL_ADMIN')),
 is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN(0,1)),
 created_by TEXT NOT NULL REFERENCES users(id),
 created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS access_requests(
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id),
 church_id TEXT NOT NULL REFERENCES churches(id),
 module_key TEXT NOT NULL,
 requested_actions TEXT NOT NULL DEFAULT '["view"]',
 reason TEXT,
 status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN('PENDING','APPROVED','REJECTED')),
 reviewed_by TEXT REFERENCES users(id),
 review_note TEXT,
 created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_access_requests_status ON access_requests(status,created_at DESC);
CREATE TABLE IF NOT EXISTS permission_history(
 id TEXT PRIMARY KEY,
 actor_user_id TEXT NOT NULL REFERENCES users(id),
 target_user_id TEXT NOT NULL REFERENCES users(id),
 church_id TEXT NOT NULL REFERENCES churches(id),
 module_key TEXT NOT NULL,
 action TEXT NOT NULL,
 before_json TEXT,
 after_json TEXT,
 created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_admin_assignments_user ON admin_assignments(user_id,church_id,module_key);
CREATE UNIQUE INDEX IF NOT EXISTS idx_members_church_code ON members(church_id,member_code) WHERE member_code IS NOT NULL AND member_code<>'';
CREATE INDEX IF NOT EXISTS idx_members_name ON members(church_id,name COLLATE NOCASE);
