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

