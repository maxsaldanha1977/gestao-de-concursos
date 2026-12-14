import { Prisma } from "@prisma/client";

export function requireUserForSubscription(db: Prisma.TransactionClient, actorId: string) {
  return db.user.findUniqueOrThrow({
    where: { id: actorId },
    select: {
      monthlyFee: true,
      vipAccess: true,
      vipGrantedAt: true,
    },
  });
}

export function listSubscriptionInvoiceForSubscription(
  db: Prisma.TransactionClient,
  actorId: string,
) {
  return db.subscriptionInvoice.findMany({
    where: { coordinatorId: actorId },
    orderBy: { periodStart: "desc" },
  });
}

export function updateUserForRequestDeletion(db: Prisma.TransactionClient, actorId: string) {
  return db.user.update({
    where: { id: actorId },
    data: { deletionRequestedAt: new Date() },
  });
}

export function createAuditLogForRequestDeletion(
  db: Prisma.TransactionClient,
  actorId: string,
  actorRole: string,
) {
  return db.auditLog.create({
    data: {
      actorId: actorId,
      action: `${actorRole}_DELETION_REQUESTED`,
      targetType: "USER",
      targetId: actorId,
    },
  });
}

export function listEventForDeleteParticipant(db: Prisma.TransactionClient, actorId: string) {
  return db.event.findMany({
    where: { coordinatorId: actorId },
    select: { id: true },
  });
}

export function findFirstUserForDeleteParticipant(db: Prisma.TransactionClient, userId: string) {
  return db.user.findFirst({
    where: {
      id: userId,
      role: "PARTICIPANTE",
      deletionRequestedAt: { not: null },
    },
  });
}

export function findFirstParticipationForDeleteParticipant(
  db: Prisma.TransactionClient,
  userId: string,
  eventIds: string[],
) {
  return db.participation.findFirst({
    where: { userId, eventId: { in: eventIds } },
  });
}

export function findCoordinatorParticipantForDeleteParticipant(
  db: Prisma.TransactionClient,
  actorId: string,
  userId: string,
) {
  return db.coordinatorParticipant.findUnique({
    where: {
      coordinatorId_participantId: {
        coordinatorId: actorId,
        participantId: userId,
      },
    },
  });
}

export function createAuditLogForDeleteParticipant(
  db: Prisma.TransactionClient,
  actorId: string,
  userId: string,
) {
  return db.auditLog.create({
    data: {
      actorId: actorId,
      action: "PARTICIPANT_DATA_DELETION",
      targetType: "USER",
      targetId: userId,
      details: { scope: "coordinator-events" },
    },
  });
}

export function deleteManyNotificationDeliveryForDeleteParticipant(
  db: Prisma.TransactionClient,
  userId: string,
  eventIds: string[],
) {
  return db.notificationDelivery.deleteMany({
    where: { userId, eventId: { in: eventIds } },
  });
}

export function deleteManyParticipationForDeleteParticipant(
  db: Prisma.TransactionClient,
  userId: string,
  eventIds: string[],
) {
  return db.participation.deleteMany({
    where: { userId, eventId: { in: eventIds } },
  });
}

export function deleteManyCoordinatorParticipantForDeleteParticipant(
  db: Prisma.TransactionClient,
  actorId: string,
  userId: string,
) {
  return db.coordinatorParticipant.deleteMany({
    where: { coordinatorId: actorId, participantId: userId },
  });
}

export function countParticipationForDeleteParticipant(
  db: Prisma.TransactionClient,
  userId: string,
) {
  return db.participation.count({ where: { userId } });
}

export function countCoordinatorParticipantForDeleteParticipant(
  db: Prisma.TransactionClient,
  userId: string,
) {
  return db.coordinatorParticipant.count({
    where: { participantId: userId },
  });
}

export function deleteParticipantDeliveries(db: Prisma.TransactionClient, userId: string) {
  return db.notificationDelivery.deleteMany({ where: { userId } });
}

export function updateManyAuditLogForDeleteParticipant(
  db: Prisma.TransactionClient,
  userId: string,
) {
  return db.auditLog.updateMany({
    where: { OR: [{ actorId: userId }, { targetId: userId }] },
    data: { actorId: null, targetId: null },
  });
}

export function deleteUserForDeleteParticipant(db: Prisma.TransactionClient, userId: string) {
  return db.user.delete({ where: { id: userId } });
}

export function paidMemberships(tx: Prisma.TransactionClient, userId: string, eventIds: string[]) {
  return tx.participation.findMany({
    where: { userId, eventId: { in: eventIds }, paymentDone: true },
    select: { id: true },
  });
}

export async function removePersonalHistory(tx: Prisma.TransactionClient, userId: string, eventIds: string[]) {
  const scope = { userId, eventId: { in: eventIds } };
  await tx.eventAssistant.deleteMany({ where: scope });
  await tx.eventParticipantInvitation.deleteMany({ where: { participantId: userId, eventId: scope.eventId } });
  await tx.rsvpDecision.deleteMany({ where: scope });
  await tx.paymentHistory.updateMany({ where: scope, data: {
    name: "Cadastro removido", userId: "", actorId: "", receipt: Prisma.DbNull,
  } });
}
