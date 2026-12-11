CREATE TABLE "EventParticipantInvitation" (
  "eventId" TEXT NOT NULL,
  "participantId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "acceptedAt" TIMESTAMP(3),
  CONSTRAINT "EventParticipantInvitation_pkey" PRIMARY KEY ("eventId", "participantId"),
  CONSTRAINT "EventParticipantInvitation_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "EventParticipantInvitation_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "EventParticipantInvitation_tokenHash_key" ON "EventParticipantInvitation"("tokenHash");
CREATE INDEX "EventParticipantInvitation_participantId_idx" ON "EventParticipantInvitation"("participantId");
