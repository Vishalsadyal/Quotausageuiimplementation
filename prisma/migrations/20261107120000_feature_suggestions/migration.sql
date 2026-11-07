-- CreateTable
CREATE TABLE "FeatureSuggestion" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "details" TEXT NOT NULL DEFAULT '',
    "page" TEXT NOT NULL DEFAULT '',
    "feedbackId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'new',
    "rewardDays" INTEGER NOT NULL DEFAULT 0,
    "rewardStatus" TEXT,
    "rewardExpiresAt" TIMESTAMP(3),
    "adminNote" TEXT NOT NULL DEFAULT '',
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeatureSuggestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FeatureSuggestion_status_createdAt_idx" ON "FeatureSuggestion"("status", "createdAt");

-- CreateIndex
CREATE INDEX "FeatureSuggestion_userId_createdAt_idx" ON "FeatureSuggestion"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "FeatureSuggestion_feedbackId_key" ON "FeatureSuggestion"("feedbackId");

-- AddForeignKey
ALTER TABLE "FeatureSuggestion" ADD CONSTRAINT "FeatureSuggestion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeatureSuggestion" ADD CONSTRAINT "FeatureSuggestion_feedbackId_fkey" FOREIGN KEY ("feedbackId") REFERENCES "Feedback"("id") ON DELETE SET NULL ON UPDATE CASCADE;
