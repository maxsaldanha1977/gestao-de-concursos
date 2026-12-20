import { Prisma } from "@prisma/client";

export function findFirstUserForAcceptForCoordinator(
  db: Prisma.TransactionClient,
  coordinator: string,
) {
  return db.user.findFirst({
    where: { ...(coordinator.includes("@") ? { email: coordinator } : { id: coordinator }), role: "COORDENADOR", active: true },
    select: { id: true, name: true, email: true },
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
    select: { id: true, participantId: true },
  });
}

export function confirmPendingAccount(db: Prisma.TransactionClient, id: string, participantId: string) {
  return db.participantRegistrationRequest.updateMany({
    where: { id, status: "PENDING", participantId: null },
    data: { participantId, passwordHash: null },
  });
}

export function createParticipantRegistrationRequestForAcceptForCoordinator(
  db: Prisma.TransactionClient,
  coordinator: { id: string; name: string; email: string },
  name: string,
  email: string,
  cpf: string,
  phone: string,
  participantId: string | undefined,
  passwordHash: string | null,
) {
  return db.participantRegistrationRequest.create({
    data: {
      coordinatorId: coordinator.id,
      participantId,
      passwordHash,
      name,
      email,
      cpf,
      phone,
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
