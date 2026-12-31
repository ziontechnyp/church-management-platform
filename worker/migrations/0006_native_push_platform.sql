ALTER TABLE push_subscriptions
ADD COLUMN platform TEXT NOT NULL DEFAULT 'web'
CHECK (platform IN ('web', 'android', 'ios'));

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_church_platform
ON push_subscriptions(church_id, platform, is_active);
