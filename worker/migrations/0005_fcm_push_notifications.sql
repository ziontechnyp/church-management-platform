-- FCM web push: browser subscriptions and notification deep links.
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS push_subscriptions (
  token TEXT PRIMARY KEY,
  church_id TEXT NOT NULL REFERENCES churches(id) ON DELETE CASCADE,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN(0,1)),
  created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_seen_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_church ON push_subscriptions(church_id,is_active);
ALTER TABLE notification_requests ADD COLUMN recipient_scope TEXT NOT NULL DEFAULT 'CHURCH';
ALTER TABLE notification_requests ADD COLUMN target_screen TEXT NOT NULL DEFAULT 'home';
ALTER TABLE notification_requests ADD COLUMN target_item_id TEXT;
ALTER TABLE notification_requests ADD COLUMN target_item_title TEXT;
ALTER TABLE notification_requests ADD COLUMN sent_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE notification_requests ADD COLUMN failed_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE notification_requests ADD COLUMN sent_at TEXT;
ALTER TABLE notification_requests ADD COLUMN delivery_error TEXT;