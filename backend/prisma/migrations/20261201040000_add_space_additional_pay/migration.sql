ALTER TABLE "Space"
ADD COLUMN "hasAdditionalTime" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "additionalPayAmount" DECIMAL(65,30);
