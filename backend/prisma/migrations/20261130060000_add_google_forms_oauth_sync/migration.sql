ALTER TABLE "User"
ADD COLUMN "participantRegistrationFormEditUrl" TEXT,
ADD COLUMN "participantRegistrationFormId" TEXT,
ADD COLUMN "participantGoogleRefreshToken" TEXT,
ADD COLUMN "participantGoogleLastSyncAt" TIMESTAMP(3),
ADD COLUMN "participantGoogleSyncError" TEXT,
ADD COLUMN "participantGoogleQuestionMap" JSONB;
