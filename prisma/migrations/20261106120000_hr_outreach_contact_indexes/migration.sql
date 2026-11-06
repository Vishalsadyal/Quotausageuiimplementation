-- These two indexes were in schema.prisma (commit 13d81e8) but no migration created them.
-- CreateIndex
CREATE INDEX IF NOT EXISTS "HROutreachContact_userId_company_idx" ON "HROutreachContact"("userId", "company");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "HROutreachContact_userId_createdAt_idx" ON "HROutreachContact"("userId", "createdAt");
