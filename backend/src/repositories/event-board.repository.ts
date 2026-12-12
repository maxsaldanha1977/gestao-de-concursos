import { Prisma } from "@prisma/client";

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
