DELETE FROM "Assignment" AS assignment
USING "Space" AS space
WHERE assignment."spaceId" = space."id"
  AND space."type" = 'SALA_COORDENACAO';

UPDATE "Space"
SET "requiredStaff" = 0
WHERE "type" = 'SALA_COORDENACAO'
  AND "requiredStaff" <> 0;
