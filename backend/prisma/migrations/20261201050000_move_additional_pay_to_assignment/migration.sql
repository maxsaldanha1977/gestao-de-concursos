ALTER TABLE "Assignment"
ADD COLUMN IF NOT EXISTS "additionalPayAmount" DECIMAL(65,30);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'Space'
      AND column_name = 'additionalPayAmount'
  ) THEN
    EXECUTE '
      UPDATE "Assignment" AS assignment
      SET "additionalPayAmount" = space."additionalPayAmount"
      FROM "Space" AS space
      WHERE assignment."spaceId" = space."id"
        AND assignment."additionalTime" = true
        AND assignment."additionalPayAmount" IS NULL
        AND space."additionalPayAmount" IS NOT NULL
    ';
  END IF;
END $$;

UPDATE "Assignment" AS assignment
SET "additionalPayAmount" = job_function."additionalPayAmount"
FROM "JobFunction" AS job_function
WHERE assignment."functionId" = job_function."id"
  AND assignment."additionalTime" = true
  AND assignment."additionalPayAmount" IS NULL
  AND job_function."additionalPayAmount" IS NOT NULL;

ALTER TABLE "Space"
DROP COLUMN IF EXISTS "additionalPayAmount";
