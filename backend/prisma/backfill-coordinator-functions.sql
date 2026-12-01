INSERT INTO "CoordinatorFunction" ("id", "coordinatorId", "name", "spaceType", "active")
SELECT
    gen_random_uuid()::text,
    u."id",
    default_function."name",
    default_function."spaceType"::"CoordinatorFunctionSpaceType",
    true
FROM "User" u
CROSS JOIN (
    VALUES
        ('Fiscal de Sala', 'SALA'),
        ('Chefe de Sala', 'SALA'),
        ('Fiscal de prova', 'SALA'),
        ('Aplicador de prova', 'SALA'),
        ('Fiscal Volante', 'CORREDOR'),
        ('Fiscal de Banheiro', 'BANHEIRO'),
        ('Fiscal ledor', 'SALA'),
        ('Fiscal transcritor', 'SALA'),
        ('Técnico de informática', 'SALA')
) AS default_function("name", "spaceType")
WHERE u."role" = 'COORDENADOR'
  AND NOT EXISTS (
      SELECT 1
      FROM "CoordinatorFunction" cf
      WHERE cf."coordinatorId" = u."id"
        AND lower(cf."name") = lower(default_function."name")
  )
ON CONFLICT ("coordinatorId", "name") DO NOTHING;

UPDATE "CoordinatorFunction" cf
SET "spaceType" = default_function."spaceType"::"CoordinatorFunctionSpaceType"
FROM (
    VALUES
        ('Fiscal de Sala', 'SALA'),
        ('Chefe de Sala', 'SALA'),
        ('Fiscal de prova', 'SALA'),
        ('Aplicador de prova', 'SALA'),
        ('Fiscal Aplicador', 'SALA'),
        ('Fiscal Volante', 'CORREDOR'),
        ('Fiscal de Banheiro', 'BANHEIRO'),
        ('Fiscal ledor', 'SALA'),
        ('Fiscal transcritor', 'SALA'),
        ('Técnico de informática', 'SALA'),
        ('Tecnico de informatica', 'SALA')
) AS default_function("name", "spaceType")
WHERE lower(cf."name") = lower(default_function."name");

INSERT INTO "CoordinatorFunction" ("id", "coordinatorId", "name", "spaceType", "active")
SELECT
    gen_random_uuid()::text,
    names."coordinatorId",
    names."name",
    CASE
        WHEN lower(names."name") = 'fiscal de banheiro' THEN 'BANHEIRO'
        WHEN lower(names."name") = 'fiscal volante' THEN 'CORREDOR'
        WHEN lower(names."name") IN (
            'fiscal ledor',
            'fiscal transcritor',
            'técnico de informática',
            'tecnico de informatica'
        ) THEN 'SALA'
        ELSE 'SALA'
    END::"CoordinatorFunctionSpaceType",
    true
FROM (
    SELECT DISTINCT ON (e."coordinatorId", lower(jf."name"))
        e."coordinatorId",
        jf."name"
    FROM "JobFunction" jf
    JOIN "Event" e ON e."id" = jf."eventId"
    ORDER BY e."coordinatorId", lower(jf."name"), jf."name"
) names
WHERE NOT EXISTS (
    SELECT 1
    FROM "CoordinatorFunction" cf
    WHERE cf."coordinatorId" = names."coordinatorId"
      AND lower(cf."name") = lower(names."name")
)
ON CONFLICT ("coordinatorId", "name") DO NOTHING;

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

UPDATE "JobFunction" jf
SET "coordinatorFunctionId" = cf."id"
FROM "Event" e, "CoordinatorFunction" cf
WHERE e."id" = jf."eventId"
  AND cf."coordinatorId" = e."coordinatorId"
  AND lower(cf."name") = lower(jf."name")
  AND jf."coordinatorFunctionId" IS NULL;

INSERT INTO "JobFunction" ("id", "eventId", "coordinatorFunctionId", "name", "active")
SELECT
    gen_random_uuid()::text,
    e."id",
    cf."id",
    cf."name",
    true
FROM "Event" e
JOIN "CoordinatorFunction" cf
  ON cf."coordinatorId" = e."coordinatorId"
WHERE cf."active" = true
  AND lower(cf."name") IN (
      'fiscal de sala',
      'chefe de sala',
      'fiscal de prova',
      'aplicador de prova',
      'fiscal volante',
      'fiscal de banheiro',
      'fiscal ledor',
      'fiscal transcritor',
      'técnico de informática',
      'tecnico de informatica'
  )
  AND NOT EXISTS (
      SELECT 1
      FROM "JobFunction" event_function
      WHERE event_function."eventId" = e."id"
        AND event_function."coordinatorFunctionId" = cf."id"
  );

UPDATE "CoordinatorFunction" cf
SET "active" = false
WHERE cf."active" = true
  AND EXISTS (
      SELECT 1
      FROM "JobFunction" event_function
      WHERE event_function."coordinatorFunctionId" = cf."id"
        AND event_function."active" = false
  );

UPDATE "JobFunction" event_function
SET "active" = coordinator_function."active"
FROM "CoordinatorFunction" coordinator_function
WHERE event_function."coordinatorFunctionId" = coordinator_function."id"
  AND event_function."active" IS DISTINCT FROM coordinator_function."active";
