-- Atribui os cadastros legados apenas na criação da coluna.
DO $$
BEGIN
  IF to_regclass('"User"') IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'User' AND column_name = 'boardCoordinatorId'
  ) THEN
    ALTER TABLE "User" ADD COLUMN "boardCoordinatorId" TEXT
      REFERENCES "User"(id) ON DELETE SET NULL ON UPDATE CASCADE;
    CREATE INDEX "User_boardCoordinatorId_idx" ON "User"("boardCoordinatorId");
    IF to_regclass('"EventBoardMember"') IS NOT NULL THEN
      UPDATE "User" u SET "boardCoordinatorId" = owner.id
      FROM (
        SELECT m."userId", min(e."coordinatorId") AS id
        FROM "EventBoardMember" m JOIN "Event" e ON e.id = m."eventId"
        GROUP BY m."userId" HAVING count(DISTINCT e."coordinatorId") = 1
      ) owner
      WHERE u.id = owner."userId" AND u.role = 'RESPONSAVEL_BANCA';
    END IF;
  END IF;
END $$;
