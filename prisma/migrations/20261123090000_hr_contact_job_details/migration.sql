-- HR Contacts filters: work mode, job type and experience read from the hiring post.
ALTER TABLE "HrContact" ADD COLUMN IF NOT EXISTS "workMode" TEXT NOT NULL DEFAULT '';
ALTER TABLE "HrContact" ADD COLUMN IF NOT EXISTS "jobType" TEXT NOT NULL DEFAULT '';
ALTER TABLE "HrContact" ADD COLUMN IF NOT EXISTS "expMin" INTEGER;
ALTER TABLE "HrContact" ADD COLUMN IF NOT EXISTS "expMax" INTEGER;
