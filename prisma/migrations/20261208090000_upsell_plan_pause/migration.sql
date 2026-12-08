-- Upgrades pause a lower timed plan instead of dropping it, and the one-time Pro Connect trial.
ALTER TABLE "User" ADD COLUMN "planAfterExpiryUntil" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "connectTrialAt" TIMESTAMP(3);
