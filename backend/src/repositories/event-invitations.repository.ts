import { ConfirmEventInvitationDto } from "../models/team.dto";
import { Prisma } from "@prisma/client";
import { createHash } from "node:crypto";

const coordinatorForm = { select: { participantRegistrationFormUrl: true } } as const;

export function findEventParticipantInvitationForPreview(
  db: Prisma.TransactionClient,
  dto: ConfirmEventInvitationDto,
) {
  return db.eventParticipantInvitation.findUnique({
    where: { tokenHash: createHash("sha256").update(dto.code).digest("hex") },
    select: {
      offer: true,
      acceptedAt: true,
      expiresAt: true,
      event: { select: { name: true, date: true, coordinator: coordinatorForm } },
      participant: { select: { active: true, role: true } },
    },
  });
}

export function findFirstEventParticipantInvitationForConfirm(
  db: Prisma.TransactionClient,
  tokenHash: string,
  acceptedAt: Date,
) {
  return db.eventParticipantInvitation.findFirst({
    where: {
      tokenHash,
      expiresAt: { gt: acceptedAt },
      participant: { active: true, role: "PARTICIPANTE" },
    },
    select: {
      eventId: true, participantId: true, acceptedAt: true, offer: true,
      event: { select: { coordinator: coordinatorForm } },
    },
  });
}

export function updateManyEventParticipantInvitationForConfirm(
  db: Prisma.TransactionClient,
  tokenHash: string,
  acceptedAt: Date,
) {
  return db.eventParticipantInvitation.updateMany({
    where: { tokenHash, acceptedAt: null, expiresAt: { gt: acceptedAt } },
    data: { acceptedAt },
  });
}

export function upsertParticipationForConfirm(
  db: Prisma.TransactionClient,
  eventId: string,
  userId: string,
  invitedFunctionId?: string,
) {
  return db.participation.upsert({
    where: { eventId_userId: { eventId, userId } },
    create: { eventId, userId, invitedFunctionId },
    update: { invitedFunctionId },
  });
}

export function findAcceptedInvitation(db: Prisma.TransactionClient, tokenHash: string) {
  return db.eventParticipantInvitation.findFirst({
    where: { tokenHash, acceptedAt: { not: null } },
    select: { eventId: true },
  });
}
