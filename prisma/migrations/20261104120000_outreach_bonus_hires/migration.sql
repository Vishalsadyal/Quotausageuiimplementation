-- Signup bonus usable only for WhatsApp / email recruiter outreach (new accounts from 2026-11-04).
ALTER TABLE "User" ADD COLUMN "outreachBonusHires" INTEGER NOT NULL DEFAULT 0;
