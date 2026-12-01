ALTER TABLE "JobFunction"
ADD COLUMN "additionalPayAmount" DECIMAL(65,30);

ALTER TABLE "Assignment"
ADD COLUMN "additionalTime" BOOLEAN NOT NULL DEFAULT false;
