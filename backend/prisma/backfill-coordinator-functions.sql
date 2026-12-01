INSERT INTO "CoordinatorFunction" ("id", "coordinatorId", "name", "spaceType", "active")
SELECT
    gen_random_uuid()::text,
    u."id",
    default_function."name",
    default_function."spaceType"::"SpaceType",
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
        ('Fiscal ledor', 'SALA_APOIO'),
        ('Fiscal transcritor', 'SALA_APOIO'),
        ('Técnico de informática', 'SALA_APOIO')
) AS default_function("name", "spaceType")
WHERE u."role" = 'COORDENADOR'
  AND NOT EXISTS (
      SELECT 1
      FROM "CoordinatorFunction" cf
      WHERE cf."coordinatorId" = u."id"
        AND lower(cf."name") = lower(default_function."name")
  )
ON CONFLICT ("coordinatorId", "name") DO NOTHING;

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
        ) THEN 'SALA_APOIO'
        ELSE 'SALA'
    END::"SpaceType",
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

UPDATE "JobFunction" jf
SET "coordinatorFunctionId" = cf."id"
FROM "Event" e, "CoordinatorFunction" cf
WHERE e."id" = jf."eventId"
  AND cf."coordinatorId" = e."coordinatorId"
  AND lower(cf."name") = lower(jf."name")
  AND jf."coordinatorFunctionId" IS NULL;
