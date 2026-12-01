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

ALTER TABLE "CoordinatorFunction"
    ALTER COLUMN "spaceType" DROP DEFAULT;
ALTER TABLE "CoordinatorFunction"
    ALTER COLUMN "spaceType" TYPE "CoordinatorFunctionSpaceType"
    USING (
        CASE "spaceType"::text
            WHEN 'SALA_APOIO' THEN 'SALA'
            ELSE "spaceType"::text
        END
    )::"CoordinatorFunctionSpaceType";
ALTER TABLE "CoordinatorFunction"
    ALTER COLUMN "spaceType"
    SET DEFAULT 'SALA'::"CoordinatorFunctionSpaceType";

CREATE TABLE "EventAssistantFloor" (
    "eventId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "floorId" TEXT NOT NULL,
    CONSTRAINT "EventAssistantFloor_pkey"
        PRIMARY KEY ("eventId", "userId", "floorId"),
    CONSTRAINT "EventAssistantFloor_eventId_userId_fkey"
        FOREIGN KEY ("eventId", "userId")
        REFERENCES "EventAssistant"("eventId", "userId")
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EventAssistantFloor_floorId_fkey"
        FOREIGN KEY ("floorId") REFERENCES "Floor"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "EventAssistantFloor_floorId_idx"
    ON "EventAssistantFloor"("floorId");

INSERT INTO "EventAssistantFloor" ("eventId", "userId", "floorId")
SELECT "eventId", "userId", "floorId"
FROM "EventAssistant"
WHERE "floorId" IS NOT NULL AND "allFloors" = false
ON CONFLICT DO NOTHING;
