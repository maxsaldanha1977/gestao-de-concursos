import { Prisma } from "@prisma/client";

import { boardAccountFields } from "../models/board.model";

function managedAccount(id: string, coordinatorId: string): Prisma.UserWhereUniqueInput {
  return {
    id,
    role: "RESPONSAVEL_BANCA",
    boardCoordinatorId: coordinatorId,
    boardEvents: { none: { event: { coordinatorId: { not: coordinatorId } } } },
  };
}

export function listBoardAccounts(db: Prisma.TransactionClient, coordinatorId: string) {
  return db.user.findMany({
    where: {
      role: "RESPONSAVEL_BANCA",
      OR: [{ boardCoordinatorId: coordinatorId }, { boardEvents: { some: { event: { coordinatorId } } } }],
    },
    select: {
      ...boardAccountFields,
      boardCoordinatorId: true,
      _count: { select: { boardEvents: { where: { event: { coordinatorId: { not: coordinatorId } } } } } },
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}

export function findBoardAccount(db: Prisma.TransactionClient, id: string, coordinatorId: string) {
  return db.user.findUnique({
    where: managedAccount(id, coordinatorId),
    select: boardAccountFields,
  });
}

export function updateBoardAccount(
  db: Prisma.TransactionClient,
  id: string,
  coordinatorId: string,
  data: Prisma.UserUpdateInput,
) {
  return db.user.update({
    where: managedAccount(id, coordinatorId),
    data,
    select: boardAccountFields,
  });
}

export function deleteBoardAccount(db: Prisma.TransactionClient, id: string, coordinatorId: string) {
  return db.user.delete({
    where: managedAccount(id, coordinatorId),
    select: { id: true },
  });
}

export function logBoardAccountChange(
  db: Prisma.TransactionClient,
  actorId: string,
  targetId: string,
  action: "BOARD_MEMBER_UPDATED" | "BOARD_MEMBER_DELETED",
) {
  return db.auditLog.create({ data: { actorId, targetId, action, targetType: "USER" } });
}

export function listEventForReports(db: Prisma.TransactionClient, actorId: string) {
  return db.event.findMany({
    where: { boardMembers: { some: { userId: actorId } } },
    orderBy: [{ date: { sort: "desc", nulls: "last" } }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      organizer: true,
      date: true,
      venues: {
        select: {
          floors: {
            select: {
              spaces: {
                where: { type: "SALA" },
                select: { studentsPresent: true, studentsAbsent: true },
              },
            },
          },
        },
      },
    },
  });
}

export function findFirstEventForEnsureOwner(
  db: Prisma.TransactionClient,
  eventId: string,
  user: any,
) {
  return db.event.findFirst({
    where: { id: eventId, coordinatorId: user.sub },
    select: { id: true },
  });
}

export function findUserForAdd(db: Prisma.TransactionClient, email: string) {
  return db.user.findUnique({
    where: { email },
    select: { id: true, name: true, phone: true, role: true, active: true },
  });
}

export function upsertEventBoardMemberForAdd(
  db: Prisma.TransactionClient,
  eventId: string,
  user: { id: string },
) {
  return db.eventBoardMember.upsert({
    where: { eventId_userId: { eventId, userId: user.id } },
    create: { eventId, userId: user.id },
    update: {},
  });
}

export function deleteManyEventBoardMemberForRemove(
  db: Prisma.TransactionClient,
  eventId: string,
  userId: string,
) {
  return db.eventBoardMember.deleteMany({ where: { eventId, userId } });
}

export function findCountReportData(db: Prisma.TransactionClient, eventId: string) {
  return db.event.findUniqueOrThrow({
    where: { id: eventId },
    select: {
      countReportState: { select: { delivered: true } },
      name: true,
      date: true,
      coordinatorId: true,
      coordinator: { select: { name: true, whatsappSenderPhone: true } },
      boardMembers: {
        where: { user: { active: true, role: "RESPONSAVEL_BANCA" } },
        select: { user: { select: { phone: true } } },
      },
      venues: { select: { floors: { select: { spaces: {
        where: { type: "SALA" },
        select: {
          countsRegisteredAt: true, studentCapacity: true, studentsPresent: true, studentsAbsent: true,
          studentsIncluded: true, studentsTransferred: true,
        },
      } } } } },
    },
  });
}

// Serializa envios do mesmo evento sem manter transação aberta durante o WhatsApp.
export async function claimReport(db: Prisma.TransactionClient, eventId: string) {
  await db.countReportState.createMany({ data: [{ eventId }], skipDuplicates: true });
  for (let attempt = 0; attempt < 100; attempt++) {
    const lockedAt = new Date();
    const lock = await db.countReportState.updateMany({
      where: { eventId, OR: [{ lockedAt: null }, { lockedAt: { lt: new Date(Date.now() - 60000) } }] },
      data: { lockedAt },
    });
    if (lock.count) return lockedAt;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error("Envio de quantitativos em andamento.");
}

export function releaseReport(db: Prisma.TransactionClient, eventId: string, lockedAt: Date, delivered?: Record<string, string>) {
  return db.countReportState.updateMany({
    where: { eventId, lockedAt },
    data: { lockedAt: null, delivered },
  });
}
