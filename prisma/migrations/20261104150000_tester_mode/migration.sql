-- Tester mode: admin-set tester flag and the extension's apply reports.
ALTER TABLE "User" ADD COLUMN "isTester" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "TesterReport" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "streak" INTEGER NOT NULL DEFAULT 0,
    "best" INTEGER NOT NULL DEFAULT 0,
    "jobUrl" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL DEFAULT '',
    "company" TEXT NOT NULL DEFAULT '',
    "reason" TEXT NOT NULL DEFAULT '',
    "pageUrl" TEXT NOT NULL DEFAULT '',
    "stepLog" JSONB,
    "html" TEXT,
    "extVersion" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TesterReport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TesterReport_userId_provider_createdAt_idx" ON "TesterReport"("userId", "provider", "createdAt");
CREATE INDEX "TesterReport_outcome_createdAt_idx" ON "TesterReport"("outcome", "createdAt");
CREATE INDEX "TesterReport_createdAt_idx" ON "TesterReport"("createdAt");

ALTER TABLE "TesterReport" ADD CONSTRAINT "TesterReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
