-- Additive upgrade for the venue hierarchy. Existing rows are retained; new
-- hierarchy and metadata columns are nullable until the backfill runs.
ALTER TABLE "Floor" ADD COLUMN IF NOT EXISTS "buildingId" TEXT;
ALTER TABLE "Floor" ADD COLUMN IF NOT EXISTS "code" TEXT;
ALTER TABLE "Sector" ADD COLUMN IF NOT EXISTS "code" TEXT;

CREATE TABLE IF NOT EXISTS "Building" (
    "id" TEXT NOT NULL,
    "venueId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    CONSTRAINT "Building_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Assignment_participationId_key" ON "Assignment"("participationId");
CREATE UNIQUE INDEX IF NOT EXISTS "Floor_buildingId_code_key" ON "Floor"("buildingId", "code");
CREATE UNIQUE INDEX IF NOT EXISTS "Sector_floorId_code_key" ON "Sector"("floorId", "code");

DO $$ BEGIN
    ALTER TABLE "Building" ADD CONSTRAINT "Building_venueId_fkey"
      FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "Floor" ADD CONSTRAINT "Floor_buildingId_fkey"
      FOREIGN KEY ("buildingId") REFERENCES "Building"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM pg_enum e
        JOIN pg_type t ON t.oid = e.enumtypid
        WHERE t.typname = 'SpaceType'
          AND e.enumlabel = 'SALA_APOIO'
    ) THEN
        IF to_regclass('"Space"') IS NOT NULL THEN
            EXECUTE 'UPDATE "Space" SET "type" = ''SALA'' WHERE "type"::text = ''SALA_APOIO''';
        END IF;

        IF to_regclass('"CoordinatorFunction"') IS NOT NULL
           AND EXISTS (
               SELECT 1 FROM information_schema.columns
               WHERE table_name = 'CoordinatorFunction'
                 AND column_name = 'spaceType'
           ) THEN
            EXECUTE 'UPDATE "CoordinatorFunction" SET "spaceType" = ''SALA'' WHERE "spaceType"::text = ''SALA_APOIO''';
            ALTER TABLE "CoordinatorFunction" ALTER COLUMN "spaceType" DROP DEFAULT;
        END IF;

        ALTER TYPE "SpaceType" RENAME TO "SpaceType_old";
        CREATE TYPE "SpaceType" AS ENUM (
            'SALA',
            'CORREDOR',
            'BANHEIRO',
            'SALA_COORDENACAO'
        );

        IF to_regclass('"Space"') IS NOT NULL THEN
            ALTER TABLE "Space" ALTER COLUMN "type" TYPE "SpaceType"
              USING "type"::text::"SpaceType";
        END IF;

        IF to_regclass('"CoordinatorFunction"') IS NOT NULL
           AND EXISTS (
               SELECT 1 FROM information_schema.columns
               WHERE table_name = 'CoordinatorFunction'
                 AND column_name = 'spaceType'
           ) THEN
            ALTER TABLE "CoordinatorFunction" ALTER COLUMN "spaceType" TYPE "SpaceType"
              USING "spaceType"::text::"SpaceType";
            ALTER TABLE "CoordinatorFunction" ALTER COLUMN "spaceType" SET DEFAULT 'SALA'::"SpaceType";
        END IF;

        DROP TYPE "SpaceType_old";
    END IF;
END $$;

