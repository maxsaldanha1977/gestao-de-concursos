import { Prisma } from "@prisma/client";

export function findFirstUserForAcceptForCoordinator(
  db: Prisma.TransactionClient,
  coordinatorId: string,
) {
  return db.user.findFirst({
    where: { id: coordinatorId, role: "COORDENADOR", active: true },
    select: { id: true, name: true, email: true },
  });
}

export function findParticipantRegistrationRequestForAcceptForCoordinator(
  db: Prisma.TransactionClient,
  sourceResponseId: string,
) {
  return db.participantRegistrationRequest.findUnique({
    where: { sourceResponseId },
    select: { id: true, coordinatorId: true, status: true },
  });
}

export function findUserForAcceptForCoordinator(db: Prisma.TransactionClient, email: string) {
  return db.user.findUnique({ where: { email } });
}

export function findUserByCpfForAcceptForCoordinator(db: Prisma.TransactionClient, cpf: string) {
  return db.user.findUnique({ where: { cpf } });
}

export function findCoordinatorParticipantForAcceptForCoordinator(
  db: Prisma.TransactionClient,
  coordinator: { id: string; name: string; email: string },
  existing: { id: string },
) {
  return db.coordinatorParticipant.findUnique({
    where: {
      coordinatorId_participantId: {
        coordinatorId: coordinator.id,
        participantId: existing.id,
      },
    },
    select: { participantId: true },
  });
}

export function findFirstParticipantRegistrationRequestForAcceptForCoordinator(
  db: Prisma.TransactionClient,
  coordinator: { id: string; name: string; email: string },
  email: string,
) {
  return db.participantRegistrationRequest.findFirst({
    where: {
      coordinatorId: coordinator.id,
      email,
      status: "PENDING",
    },
    select: { id: true },
  });
}

export function createParticipantRegistrationRequestForAcceptForCoordinator(
  db: Prisma.TransactionClient,
  coordinator: { id: string; name: string; email: string },
  sourceResponseId: string | null,
  name: string,
  email: string,
  cpf: string,
  phone: string,
  pix: { pixKey: string | null; pixKeyType: string | null },
) {
  return db.participantRegistrationRequest.create({
    data: {
      coordinatorId: coordinator.id,
      sourceResponseId,
      name,
      email,
      cpf,
      phone,
      ...pix,
    },
  });
}

export function updateParticipantRegistrationRequestForAcceptForCoordinator(
  db: Prisma.TransactionClient,
  request: { id: string },
  e: any,
) {
  return db.participantRegistrationRequest.update({
    where: { id: request.id },
    data: {
      coordinatorNotificationError: String(e?.message || e).slice(0, 500),
    },
  });
}
