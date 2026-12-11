ALTER TYPE "AccessRole" ADD VALUE 'RESPONSAVEL_BANCA';

CREATE TABLE "EventBoardMember" (
    "eventId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    CONSTRAINT "EventBoardMember_pkey" PRIMARY KEY ("eventId", "userId"),
    CONSTRAINT "EventBoardMember_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EventBoardMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "EventBoardMember_userId_idx" ON "EventBoardMember"("userId");
