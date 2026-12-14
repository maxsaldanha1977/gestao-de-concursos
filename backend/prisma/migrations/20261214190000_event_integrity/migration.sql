-- AlterTable
ALTER TABLE "EventAssistant" ADD COLUMN     "functionId" TEXT;

-- AlterTable
ALTER TABLE "Participation" ADD COLUMN     "paymentSnapshot" JSONB;

-- AlterTable
ALTER TABLE "MailbagCheck" ADD COLUMN     "correctionReason" TEXT,
ADD COLUMN     "replacesId" TEXT;

-- CreateTable
CREATE TABLE "PaymentHistory" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "snapshot" JSONB,
    "receipt" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RsvpDecision" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "confirmed" BOOLEAN NOT NULL,
    "examDay" TIMESTAMP(3) NOT NULL,
    "respondedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RsvpDecision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PaymentHistory_eventId_userId_createdAt_idx" ON "PaymentHistory"("eventId", "userId", "createdAt");

-- CreateIndex
CREATE INDEX "RsvpDecision_eventId_respondedAt_idx" ON "RsvpDecision"("eventId", "respondedAt");

-- AddForeignKey
ALTER TABLE "EventAssistant" ADD CONSTRAINT "EventAssistant_functionId_fkey" FOREIGN KEY ("functionId") REFERENCES "JobFunction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentHistory" ADD CONSTRAINT "PaymentHistory_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RsvpDecision" ADD CONSTRAINT "RsvpDecision_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

