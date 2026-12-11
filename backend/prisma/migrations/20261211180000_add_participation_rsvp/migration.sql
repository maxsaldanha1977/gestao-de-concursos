ALTER TABLE "Participation"
    ADD COLUMN "rsvpAttemptedAt" TIMESTAMP(3),
    ADD COLUMN "rsvpSentFor" TIMESTAMP(3),
    ADD COLUMN "rsvpConfirmedFor" TIMESTAMP(3);
