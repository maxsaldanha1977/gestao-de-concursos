import { Prisma } from "@prisma/client";

export function findSessionAccount(db: Prisma.TransactionClient, userId: string) {
  const now = new Date();
  return db.user.findUnique({
    where: { id: userId },
    select: {
      active: true,
      role: true,
      mustChangePassword: true,
      passwordSessionVersion: true,
      monthlyFee: true,
      subscriptionInvoices: {
        where: { paidAt: { lte: now }, periodStart: { lte: now }, periodEnd: { gt: now } },
        select: { periodEnd: true }, take: 1,
      },
      vipAccess: true,
    },
  });
}

export function findAssistantAccess(db: Prisma.TransactionClient, userId: string) {
  return db.eventAssistant.findFirst({
    where: { userId, event: { participations: { some: { userId } } } },
    select: { userId: true },
  });
}
