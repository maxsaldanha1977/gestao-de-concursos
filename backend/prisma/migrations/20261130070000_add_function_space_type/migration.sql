ALTER TABLE "CoordinatorFunction"
ADD COLUMN "spaceType" "SpaceType" NOT NULL DEFAULT 'SALA';

UPDATE "CoordinatorFunction"
SET "spaceType" = CASE
  WHEN lower("name") = 'fiscal de banheiro' THEN 'BANHEIRO'::"SpaceType"
  WHEN lower("name") = 'fiscal volante' THEN 'CORREDOR'::"SpaceType"
  WHEN lower("name") IN (
    'fiscal ledor',
    'fiscal transcritor',
    'técnico de informática',
    'tecnico de informatica'
  ) THEN 'SALA_APOIO'::"SpaceType"
  ELSE 'SALA'::"SpaceType"
END;

UPDATE "CoordinatorFunction" legacy
SET "name" = 'Aplicador de prova'
WHERE lower(legacy."name") = 'fiscal aplicador'
  AND NOT EXISTS (
    SELECT 1
    FROM "CoordinatorFunction" current_function
    WHERE current_function."coordinatorId" = legacy."coordinatorId"
      AND lower(current_function."name") = 'aplicador de prova'
  );

UPDATE "JobFunction" event_function
SET "name" = 'Aplicador de prova'
FROM "CoordinatorFunction" coordinator_function
WHERE event_function."coordinatorFunctionId" = coordinator_function."id"
  AND lower(coordinator_function."name") = 'aplicador de prova'
  AND lower(event_function."name") = 'fiscal aplicador';

UPDATE "CoordinatorFunction" legacy
SET "active" = false
WHERE lower(legacy."name") = 'fiscal aplicador'
  AND EXISTS (
    SELECT 1
    FROM "CoordinatorFunction" current_function
    WHERE current_function."coordinatorId" = legacy."coordinatorId"
      AND lower(current_function."name") = 'aplicador de prova'
  );

UPDATE "JobFunction" event_function
SET "active" = false
FROM "CoordinatorFunction" legacy
WHERE event_function."coordinatorFunctionId" = legacy."id"
  AND lower(legacy."name") = 'fiscal aplicador';

INSERT INTO "CoordinatorFunction" ("id", "coordinatorId", "name", "spaceType", "active")
SELECT
  gen_random_uuid()::text,
  coordinator."id",
  default_function."name",
  default_function."spaceType"::"SpaceType",
  true
FROM "User" coordinator
CROSS JOIN (
  VALUES
    ('Fiscal de prova', 'SALA'),
    ('Aplicador de prova', 'SALA'),
    ('Fiscal ledor', 'SALA_APOIO'),
    ('Fiscal transcritor', 'SALA_APOIO'),
    ('Técnico de informática', 'SALA_APOIO')
) AS default_function("name", "spaceType")
WHERE coordinator."role" = 'COORDENADOR'
  AND NOT EXISTS (
    SELECT 1
    FROM "CoordinatorFunction" existing
    WHERE existing."coordinatorId" = coordinator."id"
      AND lower(existing."name") = lower(default_function."name")
  );

INSERT INTO "JobFunction" ("id", "eventId", "coordinatorFunctionId", "name", "active")
SELECT
  gen_random_uuid()::text,
  e."id",
  coordinator_function."id",
  coordinator_function."name",
  true
FROM "Event" e
JOIN "CoordinatorFunction" coordinator_function
  ON coordinator_function."coordinatorId" = e."coordinatorId"
WHERE coordinator_function."active" = true
  AND lower(coordinator_function."name") IN (
    'fiscal de prova',
    'aplicador de prova',
    'fiscal ledor',
    'fiscal transcritor',
    'técnico de informática',
    'tecnico de informatica'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM "JobFunction" event_function
    WHERE event_function."eventId" = e."id"
      AND event_function."coordinatorFunctionId" = coordinator_function."id"
  );
