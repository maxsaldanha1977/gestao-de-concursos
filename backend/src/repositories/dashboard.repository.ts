import { Prisma } from "@prisma/client";

export function listParticipationForAbsences(db: Prisma.TransactionClient, actorId: string) {
  return db.participation.findMany({
    where: { attendance: "FALTOU", event: { coordinatorId: actorId } },
    include: {
      user: { select: { name: true } },
      event: { select: { id: true, name: true, date: true } },
      assignments: {
        include: {
          function: true,
          space: {
            include: {
              sector: true,
              floor: { include: { venue: true, building: true } },
            },
          },
        },
      },
    },
    orderBy: { event: { date: "desc" } },
  });
}

export function listParticipationForMe(db: Prisma.TransactionClient, actorId: string) {
  return db.participation.findMany({
    where: { userId: actorId },
    include: {
      event: true,
      assignments: {
        include: {
          space: {
            include: {
              sector: true,
              floor: { include: { venue: true, building: true } },
            },
          },
          function: true,
        },
      },
    },
  });
}
