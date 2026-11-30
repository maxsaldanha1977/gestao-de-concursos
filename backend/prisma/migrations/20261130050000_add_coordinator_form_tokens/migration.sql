ALTER TABLE "User"
ADD COLUMN "participantFormTokenHash" TEXT;

CREATE UNIQUE INDEX "User_participantFormTokenHash_key"
ON "User"("participantFormTokenHash");
