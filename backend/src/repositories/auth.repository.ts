import { Prisma } from "@prisma/client";

export function findSessionAccount(db: Prisma.TransactionClient, userId: string) {
  return db.user.findUnique({
    where: { id: userId },
    select: {
      active: true,
      role: true,
      mustChangePassword: true,
      passwordSessionVersion: true,
      monthlyFee: true,
      subscriptionPaidUntil: true,
      vipAccess: true,
    },
  });
}

export function findAssistantAccess(db: Prisma.TransactionClient, userId: string) {
  return db.eventAssistant.findFirst({
    where: { userId: userId },
    select: { userId: true },
  });
}
