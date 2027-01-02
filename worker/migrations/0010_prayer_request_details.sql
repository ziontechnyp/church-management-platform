-- Add optional contact and routing details to public prayer requests.
-- Requests can be submitted without a church, an account, or membership.
ALTER TABLE prayer_requests ADD COLUMN requester_email TEXT;
ALTER TABLE prayer_requests ADD COLUMN requester_phone TEXT;
ALTER TABLE prayer_requests ADD COLUMN requester_city TEXT;
ALTER TABLE prayer_requests ADD COLUMN category TEXT NOT NULL DEFAULT 'OTHER';
ALTER TABLE prayer_requests ADD COLUMN urgency TEXT NOT NULL DEFAULT 'NORMAL';
ALTER TABLE prayer_requests ADD COLUMN preferred_contact TEXT NOT NULL DEFAULT 'NONE';

CREATE INDEX IF NOT EXISTS idx_prayer_requests_category
ON prayer_requests(category,urgency,created_at DESC);
