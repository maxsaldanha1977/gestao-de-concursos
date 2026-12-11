ALTER TABLE "User"
  ADD COLUMN "passwordSessionVersion" TEXT,
  ADD COLUMN "coordinatorRecoveryHash" TEXT,
  ADD COLUMN "coordinatorRecoveryExpiresAt" TIMESTAMP(3),
  ADD COLUMN "coordinatorRecoveryRequestedAt" TIMESTAMP(3);
