CREATE TABLE "CoordinatorFunction" (
    "id" TEXT NOT NULL,
    "coordinatorId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "CoordinatorFunction_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CoordinatorFunction_coordinatorId_name_key"
ON "CoordinatorFunction"("coordinatorId", "name");

CREATE INDEX "CoordinatorFunction_coordinatorId_idx"
ON "CoordinatorFunction"("coordinatorId");

ALTER TABLE "JobFunction"
ADD COLUMN "coordinatorFunctionId" TEXT;

CREATE INDEX "JobFunction_coordinatorFunctionId_idx"
ON "JobFunction"("coordinatorFunctionId");

ALTER TABLE "CoordinatorFunction"
ADD CONSTRAINT "CoordinatorFunction_coordinatorId_fkey"
FOREIGN KEY ("coordinatorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "JobFunction"
ADD CONSTRAINT "JobFunction_coordinatorFunctionId_fkey"
FOREIGN KEY ("coordinatorFunctionId") REFERENCES "CoordinatorFunction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "CoordinatorFunction" ("id", "coordinatorId", "name", "active")
SELECT gen_random_uuid()::text, u."id", default_function."name", true
FROM "User" u
CROSS JOIN (
    VALUES
        ('Fiscal de Sala'),
        ('Chefe de Sala'),
        ('Fiscal Volante'),
        ('Fiscal de Banheiro'),
        ('Fiscal Aplicador')
) AS default_function("name")
WHERE u."role" = 'COORDENADOR'
ON CONFLICT ("coordinatorId", "name") DO NOTHING;

INSERT INTO "CoordinatorFunction" ("id", "coordinatorId", "name", "active")
SELECT gen_random_uuid()::text, names."coordinatorId", names."name", true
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
