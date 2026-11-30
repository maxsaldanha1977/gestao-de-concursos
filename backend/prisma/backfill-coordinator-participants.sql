INSERT INTO "CoordinatorParticipant" ("coordinatorId", "participantId")
SELECT DISTINCT e."coordinatorId", p."userId"
FROM "Participation" p
JOIN "Event" e ON e."id" = p."eventId"
JOIN "User" u ON u."id" = p."userId"
WHERE u."role" = 'PARTICIPANTE'
ON CONFLICT ("coordinatorId", "participantId") DO NOTHING;
