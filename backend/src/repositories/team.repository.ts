import { noticeAssignments, noticeFunction } from "./notice-assignment";
import { AssistantFloorSelection } from "../models/structure.model";
import { Prisma, $Enums } from "@prisma/client";
import { UpdateEventParticipantDto } from "../models/team.dto";

export function listParticipationForEnsureNoScheduleConflict(
  db: Prisma.TransactionClient,
  userId: string,
  event: any,
  end: Date,
) {
  return db.participation.findMany({
    where: {
      userId,
      eventId: { not: event.id },
      OR: [{ assignments: { some: {} } }, { event: { assistants: { some: { userId } } } }],
      event: {
        date: { lte: end },
      },
    },
    include: {
      event: {
        select: {
          id: true,
          name: true,
          date: true,
          scheduleDetails: true,
          teamArrival: true,
          teamDeparture: true,
          entryTime: true,
          exitNormal: true,
          exitExtra: true,
        },
      },
    },
  });
}

export function deleteManyAssignmentForRemove(db: Prisma.TransactionClient, id: string) {
  return db.assignment.deleteMany({
    where: {
      OR: [
        { participation: { eventId: id } },
        { space: { floor: { venue: { eventId: id } } } },
        { function: { eventId: id } },
      ],
    },
  });
}

export function deleteManyAssignmentForDeleteVenue(db: Prisma.TransactionClient, venueId: string) {
  return db.assignment.deleteMany({
    where: { space: { floor: { venueId } } },
  });
}

export function deleteManyAssignmentForDeleteBuilding(
  db: Prisma.TransactionClient,
  buildingId: string,
) {
  return db.assignment.deleteMany({
    where: { space: { floor: { buildingId } } },
  });
}

export function deleteManyAssignmentForDeleteFloor(db: Prisma.TransactionClient, floorId: string) {
  return db.assignment.deleteMany({ where: { space: { floorId } } });
}

export function findFirstParticipationForAddSpace(
  db: Prisma.TransactionClient,
  b: any,
  id: string,
) {
  return db.participation.findFirst({
    where: { id: String(b.participationId), eventId: id },
    include: { assignments: true },
  });
}

export function findEventAssistantForAddSpace(
  db: Prisma.TransactionClient,
  id: string,
  participation: any,
) {
  return db.eventAssistant.findUnique({
    where: {
      eventId_userId: { eventId: id, userId: participation.userId },
    },
  });
}

export function deleteManyAssignmentForAddSpace(db: Prisma.TransactionClient, participation: any) {
  return db.assignment.deleteMany({
    where: { participationId: participation.id },
  });
}

export function createAssignmentForAddSpace(
  db: Prisma.TransactionClient,
  participation: any,
  space: { id: string },
  jobFunction: any,
) {
  return db.assignment.create({
    data: {
      participationId: participation.id,
      spaceId: space.id,
      functionId: jobFunction.id,
    },
  });
}

export function countAssignmentForUpdateSpace(db: Prisma.TransactionClient, spaceId: string) {
  return db.assignment.count({
    where: { spaceId },
  });
}

export function listAssignmentForUpdateSpace(db: Prisma.TransactionClient, spaceId: string) {
  return db.assignment.findMany({
    where: { spaceId },
    include: { function: { include: { coordinatorFunction: true } } },
  });
}

export function updateManyAssignmentForUpdateSpace(db: Prisma.TransactionClient, spaceId: string) {
  return db.assignment.updateMany({
    where: { spaceId },
    data: { additionalTime: false, additionalPayAmount: null },
  });
}

export function findFirstParticipationForUpdateSpace(
  db: Prisma.TransactionClient,
  b: any,
  id: string,
) {
  return db.participation.findFirst({
    where: { id: String(b.participationId), eventId: id },
    include: { assignments: true },
  });
}

export function findEventAssistantForUpdateSpace(
  db: Prisma.TransactionClient,
  id: string,
  participation: { userId: string },
) {
  return db.eventAssistant.findUnique({
    where: {
      eventId_userId: { eventId: id, userId: participation.userId },
    },
  });
}

export function deleteManyAssignmentForUpdateSpace(
  db: Prisma.TransactionClient,
  participation: { id: string },
) {
  return db.assignment.deleteMany({
    where: { participationId: participation.id },
  });
}

export function createAssignmentForUpdateSpace(
  db: Prisma.TransactionClient,
  participation: { id: string },
  updated: { id: string },
  jobFunction: { id: string },
) {
  return db.assignment.create({
    data: {
      participationId: participation.id,
      spaceId: updated.id,
      functionId: jobFunction.id,
    },
  });
}

export function deleteManyAssignmentForDeleteSpace(db: Prisma.TransactionClient, spaceId: string) {
  return db.assignment.deleteMany({ where: { spaceId } });
}

export function deleteManyAssignmentForDeleteFunction(
  db: Prisma.TransactionClient,
  functionId: string,
) {
  return db.assignment.deleteMany({
    where: { functionId },
  });
}

export function findParticipationForInviteParticipant(
  db: Prisma.TransactionClient,
  eventId: string,
  participantId: string,
) {
  return db.participation.findUnique({
    where: { eventId_userId: { eventId, userId: participantId } },
    select: { id: true },
  });
}

export async function ensureParticipation(
  tx: Prisma.TransactionClient, eventId: string, userId: string, invitedFunctionId?: string,
) {
  // Vínculos anteriores à correção não podem devolver a gestão ao reingressar.
  await tx.eventAssistant.deleteMany({
    where: { eventId, userId, event: { participations: { none: { userId } } } },
  });
  return tx.participation.upsert({
    where: { eventId_userId: { eventId, userId } },
    create: { eventId, userId, invitedFunctionId },
    update: {},
  });
}

export function findEventAssistantForCreateParticipant(
  db: Prisma.TransactionClient,
  id: string,
  user: { id: string },
) {
  return db.eventAssistant.findUnique({
    where: { eventId_userId: { eventId: id, userId: user.id } },
  });
}

export function findParticipationForCreateParticipant(
  db: Prisma.TransactionClient,
  id: string,
  user: { id: string },
) {
  return db.participation.findUnique({
    where: { eventId_userId: { eventId: id, userId: user.id } },
    include: { assignments: true },
  });
}

export function createAssignmentForCreateParticipant(
  db: Prisma.TransactionClient,
  participation: { id: string },
  space: import("@prisma/client").Space,
  jobFunction: { id: string },
  additionalPay:
    | { additionalTime: undefined; additionalPayAmount: undefined }
    | { additionalTime: boolean; additionalPayAmount: null }
    | { additionalTime: boolean; additionalPayAmount: number },
) {
  return db.assignment.create({
    data: {
      participationId: participation.id,
      spaceId: space.id,
      functionId: jobFunction.id,
      ...additionalPay,
    },
    include: {
      space: {
        include: {
          sector: true,
          floor: { include: { venue: true, building: true } },
        },
      },
      function: true,
    },
  });
}

export function findParticipationForAddAssistant(db: Prisma.TransactionClient, id: string, b: any) {
  return db.participation.findUnique({
    where: { eventId_userId: { eventId: id, userId: String(b.userId) } },
  });
}

export function deleteManyAssignmentForAddAssistant(
  db: Prisma.TransactionClient,
  participation: { id: string },
) {
  return db.assignment.deleteMany({
    where: { participationId: participation.id },
  });
}

export function upsertEventAssistantForAddAssistant(
  db: Prisma.TransactionClient,
  id: string,
  participation: { userId: string },
  floorSelection: AssistantFloorSelection,
  functionId: string | null,
) {
  return db.eventAssistant.upsert({
    where: {
      eventId_userId: { eventId: id, userId: participation.userId },
    },
    create: {
      eventId: id,
      userId: participation.userId,
      functionId,
      floorId: floorSelection.floorIds[0] ?? null,
      allFloors: floorSelection.allFloors,
    },
    update: {
      functionId,
      floorId: floorSelection.floorIds[0] ?? null,
      allFloors: floorSelection.allFloors,
    },
  });
}

export function requireEventAssistantForAddAssistant(
  db: Prisma.TransactionClient,
  id: string,
  participation: { userId: string },
) {
  return db.eventAssistant.findUniqueOrThrow({
    where: {
      eventId_userId: { eventId: id, userId: participation.userId },
    },
    include: {
      floor: { include: { venue: true, building: true } },
      floorAssignments: {
        include: { floor: { include: { venue: true, building: true } } },
      },
    },
  });
}

export function findParticipationForSetAssistantFloor(
  db: Prisma.TransactionClient,
  id: string,
  userId: string,
) {
  return db.participation.findUnique({
    where: { eventId_userId: { eventId: id, userId } },
  });
}

export function findEventAssistantForSetAssistantFloor(
  db: Prisma.TransactionClient,
  id: string,
  userId: string,
) {
  return db.eventAssistant.findUnique({
    where: { eventId_userId: { eventId: id, userId } },
  });
}

export function deleteManyAssignmentForSetAssistantFloor(
  db: Prisma.TransactionClient,
  participation: { id: string },
) {
  return db.assignment.deleteMany({
    where: { participationId: participation.id },
  });
}

export function updateEventAssistantForSetAssistantFloor(
  db: Prisma.TransactionClient,
  id: string,
  userId: string,
  floorSelection: AssistantFloorSelection,
) {
  return db.eventAssistant.update({
    where: { eventId_userId: { eventId: id, userId } },
    data: {
      floorId: floorSelection.floorIds[0] ?? null,
      allFloors: floorSelection.allFloors,
    },
  });
}

export function requireEventAssistantForSetAssistantFloor(
  db: Prisma.TransactionClient,
  id: string,
  userId: string,
) {
  return db.eventAssistant.findUniqueOrThrow({
    where: { eventId_userId: { eventId: id, userId } },
    include: {
      floor: { include: { venue: true, building: true } },
      floorAssignments: {
        include: { floor: { include: { venue: true, building: true } } },
      },
    },
  });
}

export function deleteManyEventAssistantForRemoveAssistant(
  db: Prisma.TransactionClient,
  id: string,
  userId: string,
) {
  return db.eventAssistant.deleteMany({ where: { eventId: id, userId } });
}

export function findParticipationForRetryCredentials(
  db: Prisma.TransactionClient,
  id: string,
  userId: string,
) {
  return db.participation.findUnique({
    where: { eventId_userId: { eventId: id, userId } },
    include: { user: true },
  });
}

export function findEventAssistantForRetryCredentials(
  db: Prisma.TransactionClient,
  id: string,
  userId: string,
) {
  return db.eventAssistant.findUnique({
    where: { eventId_userId: { eventId: id, userId } },
    select: { userId: true },
  });
}

export function findParticipationForUpdateParticipant(
  db: Prisma.TransactionClient,
  id: string,
  userId: string,
) {
  return db.participation.findUnique({
    where: { eventId_userId: { eventId: id, userId } },
    include: { assignments: true, user: { select: { cpf: true } } },
  });
}

export function findEventAssistantForUpdateParticipant(
  db: Prisma.TransactionClient,
  id: string,
  userId: string,
) {
  return db.eventAssistant.findUnique({
    where: { eventId_userId: { eventId: id, userId } },
  });
}

export function updateEventAssistantForUpdateParticipant(
  db: Prisma.TransactionClient,
  id: string,
  userId: string,
  floorSelection: AssistantFloorSelection,
) {
  return db.eventAssistant.update({
    where: { eventId_userId: { eventId: id, userId } },
    data: {
      floorId: floorSelection.floorIds[0] ?? null,
      allFloors: floorSelection.allFloors,
    },
  });
}

export function deleteManyAssignmentForUpdateParticipant(
  db: Prisma.TransactionClient,
  participation: { id: string },
) {
  return db.assignment.deleteMany({
    where: { participationId: participation.id },
  });
}

export function updateAssignmentForUpdateParticipant(
  db: Prisma.TransactionClient,
  participation: {
    assignments: {
      id: string;
      spaceId: string;
      participationId: string;
      functionId: string;
      arrivalTime: string | null;
      additionalTime: boolean;
      additionalPayAmount: Prisma.Decimal | null;
    }[];
  },
  space: import("@prisma/client").Space | null,
  jobFunction: Prisma.JobFunctionGetPayload<{ include: { coordinatorFunction: true } }> | null,
  d: UpdateEventParticipantDto,
  additionalPay:
    | { additionalTime: undefined; additionalPayAmount: undefined }
    | { additionalTime: boolean; additionalPayAmount: null }
    | { additionalTime: boolean; additionalPayAmount: number },
) {
  return db.assignment.update({
    where: { id: participation.assignments[0].id },
    data: {
      spaceId: space!.id,
      functionId: jobFunction!.id,
      arrivalTime: d.arrivalTime || null,
      ...additionalPay,
    },
    include: {
      space: {
        include: {
          sector: true,
          floor: { include: { venue: true, building: true } },
        },
      },
      function: true,
    },
  });
}

export function createAssignmentForUpdateParticipant(
  db: Prisma.TransactionClient,
  participation: { id: string },
  space: import("@prisma/client").Space | null,
  jobFunction: Prisma.JobFunctionGetPayload<{ include: { coordinatorFunction: true } }> | null,
  d: UpdateEventParticipantDto,
  additionalPay:
    | { additionalTime: undefined; additionalPayAmount: undefined }
    | { additionalTime: boolean; additionalPayAmount: null }
    | { additionalTime: boolean; additionalPayAmount: number },
) {
  return db.assignment.create({
    data: {
      participationId: participation.id,
      spaceId: space!.id,
      functionId: jobFunction!.id,
      arrivalTime: d.arrivalTime || undefined,
      ...additionalPay,
    },
    include: {
      space: {
        include: {
          sector: true,
          floor: { include: { venue: true, building: true } },
        },
      },
      function: true,
    },
  });
}

export function findParticipationForDeleteParticipant(
  db: Prisma.TransactionClient,
  id: string,
  userId: string,
) {
  return db.participation.findUnique({
    where: { eventId_userId: { eventId: id, userId } },
  });
}

export function findParticipationForUnassign(
  db: Prisma.TransactionClient,
  id: string,
  userId: string,
) {
  return db.participation.findUnique({
    where: { eventId_userId: { eventId: id, userId } },
  });
}

export function deleteManyAssignmentForUnassign(
  db: Prisma.TransactionClient,
  participation: { id: string },
) {
  return db.assignment.deleteMany({
    where: { participationId: participation.id },
  });
}

export function findFirstAssignmentForUnassignAssignment(
  db: Prisma.TransactionClient,
  assignmentId: string,
  id: string,
) {
  return db.assignment.findFirst({
    where: { id: assignmentId, participation: { eventId: id } },
    select: {
      id: true,
      participationId: true,
      participation: { select: { userId: true } },
    },
  });
}

export function deleteAssignmentForUnassignAssignment(
  db: Prisma.TransactionClient,
  assignment: { id: string; participation: { userId: string }; participationId: string },
) {
  return db.assignment.delete({ where: { id: assignment.id } });
}

export function findFirstParticipationForAssign(db: Prisma.TransactionClient, b: any, id: string) {
  return db.participation.findFirst({
    where: { id: String(b.participationId), eventId: id },
    include: { assignments: true },
  });
}

export function findEventAssistantForAssign(
  db: Prisma.TransactionClient,
  id: string,
  participation: { userId: string },
) {
  return db.eventAssistant.findUnique({
    where: { eventId_userId: { eventId: id, userId: participation.userId } },
  });
}

export function deleteManyAssignmentForAssign(
  db: Prisma.TransactionClient,
  participation: { id: string },
) {
  return db.assignment.deleteMany({
    where: { participationId: participation.id },
  });
}

export function createAssignmentForAssign(
  db: Prisma.TransactionClient,
  participation: { id: string },
  space: { id: string },
  fn: { id: string },
  b: any,
  additionalTime: boolean | undefined,
) {
  return db.assignment.create({
    data: {
      participationId: participation.id,
      spaceId: space.id,
      functionId: fn.id,
      arrivalTime: b.arrivalTime ? String(b.arrivalTime) : undefined,
      additionalTime,
    },
  });
}

export function findEventAssistantForPresence(
  db: Prisma.TransactionClient,
  id: string,
  actorId: string,
) {
  return db.eventAssistant.findUnique({
    where: { eventId_userId: { eventId: id, userId: actorId } },
  });
}

export async function lockForAllocation(tx: Prisma.TransactionClient, participationId: string) {
  const [member] = await tx.$queryRaw<{ attendance: string }[]>`
    SELECT attendance FROM "Participation" WHERE id = ${participationId} FOR UPDATE
  `;
  return member;
}

// A alteração da presença já bloqueou a participação nesta transação.
export async function releaseAllocation(tx: Prisma.TransactionClient,
  member: { id: string; eventId: string; userId: string }) {
  const { eventId, userId } = member;
  await deleteManyAssignmentForUnassign(tx, member);
  await tx.eventAssistantFloor.deleteMany({ where: { eventId, userId } });
  await tx.eventAssistant.updateMany({
    where: { eventId, userId },
    data: { floorId: null, allFloors: false },
  });
}

export function eventAssistantIds(tx: Prisma.TransactionClient, eventId: string) {
  return tx.eventAssistant.findMany({ where: { eventId }, select: { userId: true } });
}

export function updateParticipationForPresence(
  db: Prisma.TransactionClient,
  id: string,
  b: any,
  actorId: string,
) {
  return db.participation.update({
    where: { eventId_userId: { eventId: id, userId: b.userId } },
    data: {
      attendance: b.attendance,
      attendanceUpdatedAt: new Date(),
      attendanceUpdatedBy: actorId,
    },
  });
}

export function findEventAssistantForPayment(
  db: Prisma.TransactionClient,
  id: string,
  actorId: string,
) {
  return db.eventAssistant.findUnique({
    where: { eventId_userId: { eventId: id, userId: actorId } },
  });
}

export function findParticipationForPayment(
  db: Prisma.TransactionClient,
  id: string,
  userId: string,
) {
  return db.participation.findUnique({
    where: { eventId_userId: { eventId: id, userId } },
    include: {
      user: true,
      event: { include: { assistants: { where: { userId }, select: { function: noticeFunction } } } },
      invitedFunction: noticeFunction,
      assignments: { select: { ...noticeAssignments.select, additionalTime: true, additionalPayAmount: true } },
    },
  });
}

export function updateManyParticipationForPayment(
  db: Prisma.TransactionClient,
  before: { id: string },
  b: any,
) {
  return db.participation.updateMany({
    where: { id: before.id, paymentDone: !b.paymentDone },
    data: { paymentDone: b.paymentDone, paymentSnapshot: b.paymentSnapshot ?? Prisma.DbNull },
  });
}

export function requireParticipationForPayment(
  db: Prisma.TransactionClient,
  before: { id: string },
) {
  return db.participation.findUniqueOrThrow({
    where: { id: before.id },
  });
}

export function findParticipationForRetryPaymentNotification(
  db: Prisma.TransactionClient,
  id: string,
  userId: string,
) {
  return db.participation.findUnique({
    where: { eventId_userId: { eventId: id, userId } },
    include: {
      user: true,
      event: { include: { assistants: { where: { userId }, select: { function: noticeFunction } } } },
      invitedFunction: noticeFunction,
      assignments: { select: { ...noticeAssignments.select, additionalTime: true, additionalPayAmount: true } },
    },
  });
}

export async function listOtherSchedules(db: Prisma.TransactionClient, id: string) {
  const assigned = await db.participation.findMany({
    where: { eventId: id, assignments: { some: {} } }, select: { userId: true },
  });
  const assistants = await db.eventAssistant.findMany({ where: { eventId: id }, select: { userId: true } });
  const ids = [...new Set([...assigned, ...assistants].map(member => member.userId))];
  if (!ids.length) return [];
  return db.event.findMany({
    where: { id: { not: id }, OR: [
      { participations: { some: { userId: { in: ids }, assignments: { some: {} } } } },
      { assistants: { some: { userId: { in: ids } } } },
    ] },
  });
}

export function countAssistantsForFunction(tx: Prisma.TransactionClient, eventId: string, functionId: string) {
  return tx.eventAssistant.count({ where: { eventId, functionId } });
}
