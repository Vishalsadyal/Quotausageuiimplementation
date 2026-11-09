-- Additive only: two indexes, no table or data changes.
-- Token refresh / logout / impersonation look a session up by its refresh-token hash (was a full scan).
CREATE INDEX IF NOT EXISTS "Session_refreshTokenHash_idx" ON "Session"("refreshTokenHash");

-- Team lookups by action + target (linked accounts, login links, staff logins, revenue payer lookup).
CREATE INDEX IF NOT EXISTS "AuditLog_action_targetId_idx" ON "AuditLog"("action", "targetId");
