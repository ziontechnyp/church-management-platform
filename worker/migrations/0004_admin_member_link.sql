-- Connect an administrator login to the existing Members directory record.
-- The member remains stored in Google Sheets; D1 stores only this reference.
ALTER TABLE admin_accounts ADD COLUMN member_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_accounts_member_id
ON admin_accounts(member_id) WHERE member_id IS NOT NULL;
