CREATE TABLE "CoordinatorParticipant" (
    "coordinatorId" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,

    CONSTRAINT "CoordinatorParticipant_pkey" PRIMARY KEY ("coordinatorId", "participantId")
);

CREATE INDEX "CoordinatorParticipant_participantId_idx" ON "CoordinatorParticipant"("participantId");

ALTER TABLE "CoordinatorParticipant"
ADD CONSTRAINT "CoordinatorParticipant_coordinatorId_fkey"
FOREIGN KEY ("coordinatorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CoordinatorParticipant"
ADD CONSTRAINT "CoordinatorParticipant_participantId_fkey"
FOREIGN KEY ("participantId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "CoordinatorParticipant" ("coordinatorId", "participantId")
SELECT DISTINCT e."coordinatorId", p."userId"
FROM "Participation" p
JOIN "Event" e ON e."id" = p."eventId"
JOIN "User" u ON u."id" = p."userId"
WHERE u."role" = 'PARTICIPANTE'
ON CONFLICT ("coordinatorId", "participantId") DO NOTHING;
