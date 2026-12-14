import { storedRecipient } from "../utils/phone";
import { Prisma } from "@prisma/client";
import { boardAccountFields } from "../models/board.model";
import { consumedRecoveryPrefix } from "../config/recovery.config";
import { defaultCoordinatorFunctions } from "../models/structure.model";
import { randomBytes } from "node:crypto";

export function listFloorForResolveAssistantFloorSelection(
  db: Prisma.TransactionClient,
  floorIds: string[],
  eventId: string,
) {
  return db.floor.findMany({
    where: { id: { in: floorIds }, venue: { eventId } },
    select: { id: true },
  });
}

export function deleteManyEventAssistantFloorForReplaceAssistantFloorAssignments(
  db: Prisma.TransactionClient,
  eventId: string,
  userId: string,
) {
  return db.eventAssistantFloor.deleteMany({ where: { eventId, userId } });
}

export function createManyEventAssistantFloorForReplaceAssistantFloorAssignments(
  db: Prisma.TransactionClient,
  floorIds: string[],
  eventId: string,
  userId: string,
) {
  return db.eventAssistantFloor.createMany({
    data: floorIds.map((floorId) => ({ eventId, userId, floorId })),
  });
}

export function updateManyJobFunctionForSynchronizeCoordinatorFunctionEvents(
  db: Prisma.TransactionClient,
  coordinatorFunctionId: string,
  active: boolean,
) {
  return db.jobFunction.updateMany({
    where: { coordinatorFunctionId },
    data: { active },
  });
}

export function listCoordinatorFunctionForGetCoordinatorFunctions(
  db: Prisma.TransactionClient,
  coordinatorId: string,
) {
  return db.coordinatorFunction.findMany({
    where: { coordinatorId },
    orderBy: { name: "asc" },
  });
}

export function createManyCoordinatorFunctionForGetCoordinatorFunctions(
  db: Prisma.TransactionClient,
  coordinatorId: string,
) {
  return db.coordinatorFunction.createMany({
    data: defaultCoordinatorFunctions.map(({ name, spaceType }) => ({
      coordinatorId,
      name,
      spaceType,
    })),
    skipDuplicates: true,
  });
}

export function createUserForCreateBoardAccount(
  db: Prisma.TransactionClient,
  email: string,
  fullName: string,
  recipient: string,
  boardCoordinatorId: string,
) {
  return db.user.create({
    data: {
      email,
      name: fullName,
      phone: storedRecipient(recipient),
      role: "RESPONSAVEL_BANCA",
      boardCoordinatorId,
      passwordHash: consumedRecoveryPrefix + randomBytes(32).toString("hex"),
      mustChangePassword: true,
    },
    select: { ...boardAccountFields, role: true, active: true },
  });
}

export function requireUserForDeliverPaymentNotice(
  db: Prisma.TransactionClient,
  payment: {
    event: { coordinatorId: string; name: string; noticeMessages: Prisma.JsonValue | null };
  },
) {
  return db.user.findUniqueOrThrow({
    where: { id: payment.event.coordinatorId },
    select: { name: true, whatsappSenderPhone: true },
  });
}

export function updateNotificationDeliveryForDeliverPaymentNotice(
  db: Prisma.TransactionClient,
  deliveryId: string,
  error: unknown,
) {
  return db.notificationDelivery.update({
    where: { id: deliveryId },
    data: {
      status: "FAILED",
      attempts: { increment: 1 },
      lastError: String((error as Error)?.message || error).slice(0, 500),
    },
  });
}

export function markPaymentNoticeSent(db: Prisma.TransactionClient, deliveryId: string) {
  return db.notificationDelivery.update({
    where: { id: deliveryId },
    data: { status: "SENT", attempts: { increment: 1 }, lastError: null, sentAt: new Date() },
  });
}
