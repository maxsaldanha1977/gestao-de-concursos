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
    IF NOT EXISTS (
        SELECT 1 FROM pg_type WHERE typname = 'CoordinatorFunctionSpaceType'
    ) THEN
        CREATE TYPE "CoordinatorFunctionSpaceType" AS ENUM (
            'SALA',
            'CORREDOR',
            'BANHEIRO',
            'SALA_COORDENACAO',
            'ANDAR'
        );
    END IF;
END $$;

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
            ALTER TABLE "CoordinatorFunction" ALTER COLUMN "spaceType" DROP DEFAULT;
            ALTER TABLE "CoordinatorFunction" ALTER COLUMN "spaceType"
              TYPE "CoordinatorFunctionSpaceType"
              USING "spaceType"::text::"CoordinatorFunctionSpaceType";
            ALTER TABLE "CoordinatorFunction" ALTER COLUMN "spaceType"
              SET DEFAULT 'SALA'::"CoordinatorFunctionSpaceType";
        END IF;

        DROP TYPE "SpaceType_old";
    END IF;
END $$;

DO $$
BEGIN
    IF to_regclass('"CoordinatorFunction"') IS NOT NULL
       AND EXISTS (
           SELECT 1 FROM information_schema.columns
           WHERE table_name = 'CoordinatorFunction'
             AND column_name = 'spaceType'
       ) THEN
        ALTER TABLE "CoordinatorFunction" ALTER COLUMN "spaceType" DROP DEFAULT;
        ALTER TABLE "CoordinatorFunction" ALTER COLUMN "spaceType"
          TYPE "CoordinatorFunctionSpaceType"
          USING "spaceType"::text::"CoordinatorFunctionSpaceType";
        ALTER TABLE "CoordinatorFunction" ALTER COLUMN "spaceType"
          SET DEFAULT 'SALA'::"CoordinatorFunctionSpaceType";
    END IF;
END $$;

DO $$
BEGIN
    IF to_regclass('"EventAssistant"') IS NOT NULL
       AND to_regclass('"Floor"') IS NOT NULL THEN
        CREATE TABLE IF NOT EXISTS "EventAssistantFloor" (
            "eventId" TEXT NOT NULL,
            "userId" TEXT NOT NULL,
            "floorId" TEXT NOT NULL,
            CONSTRAINT "EventAssistantFloor_pkey"
              PRIMARY KEY ("eventId", "userId", "floorId")
        );

        IF EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_name = 'EventAssistant'
              AND column_name = 'floorId'
        ) THEN
            IF EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_name = 'EventAssistant'
                  AND column_name = 'allFloors'
            ) THEN
                EXECUTE 'INSERT INTO "EventAssistantFloor" ("eventId", "userId", "floorId")
                         SELECT "eventId", "userId", "floorId"
                         FROM "EventAssistant"
                         WHERE "floorId" IS NOT NULL AND "allFloors" = false
                         ON CONFLICT DO NOTHING';
            ELSE
                EXECUTE 'INSERT INTO "EventAssistantFloor" ("eventId", "userId", "floorId")
                         SELECT "eventId", "userId", "floorId"
                         FROM "EventAssistant"
                         WHERE "floorId" IS NOT NULL
                         ON CONFLICT DO NOTHING';
            END IF;
        END IF;

        BEGIN
            ALTER TABLE "EventAssistantFloor"
              ADD CONSTRAINT "EventAssistantFloor_eventId_userId_fkey"
              FOREIGN KEY ("eventId", "userId")
              REFERENCES "EventAssistant"("eventId", "userId")
              ON DELETE CASCADE ON UPDATE CASCADE;
        EXCEPTION WHEN duplicate_object THEN NULL;
        END;

        BEGIN
            ALTER TABLE "EventAssistantFloor"
              ADD CONSTRAINT "EventAssistantFloor_floorId_fkey"
              FOREIGN KEY ("floorId") REFERENCES "Floor"("id")
              ON DELETE CASCADE ON UPDATE CASCADE;
        EXCEPTION WHEN duplicate_object THEN NULL;
        END;

        CREATE INDEX IF NOT EXISTS "EventAssistantFloor_floorId_idx"
          ON "EventAssistantFloor"("floorId");
    END IF;
END $$;

