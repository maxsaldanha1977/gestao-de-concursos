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
      event: { select: { operationStatus: true, name: true, date: true, coordinator: coordinatorForm } },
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
      event: { operationStatus: { not: "ENCERRADO" } },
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
    where: { tokenHash, event: { operationStatus: { not: "ENCERRADO" } }, acceptedAt: null, expiresAt: { gt: acceptedAt } },
    data: { acceptedAt },
  });
}

export function findAcceptedInvitation(db: Prisma.TransactionClient, tokenHash: string) {
  return db.eventParticipantInvitation.findFirst({
    where: { tokenHash, acceptedAt: { not: null } },
    select: { eventId: true },
  });
}
