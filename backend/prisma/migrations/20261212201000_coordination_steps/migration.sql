BEGIN;
CREATE TABLE IF NOT EXISTS "CoordinationStep" (
  "id" TEXT PRIMARY KEY,
  "eventId" TEXT NOT NULL REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "key" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "checked" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "CoordinationStep_eventId_key_key" ON "CoordinationStep"("eventId", "key");

-- Somente itens do antigo importador. Se houver conflito, a transação preserva a origem.
WITH moved AS (
  DELETE FROM "ChecklistItem"
  WHERE "id" LIKE 'coord:' || "eventId" || ':%'
  RETURNING "id", "eventId", "description", "checked"
)
INSERT INTO "CoordinationStep" ("id", "eventId", "key", "description", "checked")
SELECT "id", "eventId", substr("id", length('coord:' || "eventId" || ':') + 1), "description", "checked"
FROM moved;
COMMIT;
