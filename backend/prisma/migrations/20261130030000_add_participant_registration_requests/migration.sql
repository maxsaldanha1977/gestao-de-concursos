CREATE TYPE "ParticipantRegistrationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "ParticipantRegistrationRequest" (
    "id" TEXT NOT NULL,
    "coordinatorId" TEXT NOT NULL,
    "participantId" TEXT,
    "sourceResponseId" TEXT,
    "name" TEXT,
    "email" TEXT,
    "cpf" TEXT,
    "phone" TEXT,
    "pixKey" TEXT,
    "pixKeyType" TEXT,
    "status" "ParticipantRegistrationStatus" NOT NULL DEFAULT 'PENDING',
    "createdAccount" BOOLEAN NOT NULL DEFAULT false,
    "coordinatorNotificationError" TEXT,
    "credentialEmailError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "ParticipantRegistrationRequest_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ParticipantRegistrationRequest_coordinatorId_fkey" FOREIGN KEY ("coordinatorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ParticipantRegistrationRequest_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ParticipantRegistrationRequest_sourceResponseId_key"
ON "ParticipantRegistrationRequest"("sourceResponseId");

CREATE INDEX "ParticipantRegistrationRequest_coordinatorId_status_created_idx"
ON "ParticipantRegistrationRequest"("coordinatorId", "status", "createdAt");

CREATE INDEX "ParticipantRegistrationRequest_coordinatorId_email_status_idx"
ON "ParticipantRegistrationRequest"("coordinatorId", "email", "status");
