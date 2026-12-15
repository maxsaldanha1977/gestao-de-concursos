CREATE TABLE IF NOT EXISTS "WhatsAppBackup" (
  "id" TEXT PRIMARY KEY,
  "coordinatorId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "category" TEXT NOT NULL,
  "recipient" TEXT NOT NULL,
  "confirmed" BOOLEAN NOT NULL,
  "pdf" BYTEA NOT NULL
);
CREATE INDEX IF NOT EXISTS "WhatsAppBackup_coordinatorId_createdAt_id_idx"
  ON "WhatsAppBackup" ("coordinatorId", "createdAt", "id");
