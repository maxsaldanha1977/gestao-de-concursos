CREATE TABLE IF NOT EXISTS "CoordinationPhase" (
  "id" TEXT PRIMARY KEY,
  "eventId" TEXT NOT NULL REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "prefix" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "time" TEXT NOT NULL,
  "group" TEXT NOT NULL,
  "position" INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "CoordinationPhase_eventId_prefix_key" ON "CoordinationPhase"("eventId", "prefix");
