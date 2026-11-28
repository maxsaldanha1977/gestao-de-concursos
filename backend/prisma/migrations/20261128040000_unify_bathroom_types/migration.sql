ALTER TYPE "SpaceType" RENAME TO "SpaceType_old";

CREATE TYPE "SpaceType" AS ENUM (
  'SALA',
  'CORREDOR',
  'BANHEIRO',
  'SALA_COORDENACAO',
  'SALA_APOIO'
);

ALTER TABLE "Space"
ALTER COLUMN "type" TYPE "SpaceType"
USING (
  CASE
    WHEN "type"::text IN (
      'BANHEIRO',
      'BANHEIRO_MASCULINO',
      'BANHEIRO_FEMININO',
      'BANHEIRO_ACESSIVEL'
    ) THEN 'BANHEIRO'
    ELSE "type"::text
  END
)::"SpaceType";

DROP TYPE "SpaceType_old";
