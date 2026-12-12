import { Prisma } from "@prisma/client";

export function requireUserForAccount(
  db: Prisma.TransactionClient,
  user: { sub: string; role: string },
) {
  return db.user.findUniqueOrThrow({
    where: { id: user.sub },
    select: {
      id: true,
      role: true,
      phone: true,
      whatsappSenderPhone: true,
      whatsappInvitationUrl: true,
    },
  });
}

export function findFirstUserForStatus(db: Prisma.TransactionClient) {
  return db.user.findFirst({
    where: { role: "MASTER" },
    select: { whatsappInvitationUrl: true },
  });
}

export function updateUserForPair(
  db: Prisma.TransactionClient,
  account: { id: string },
  sender: string,
) {
  return db.user.update({ where: { id: account.id }, data: { whatsappSenderPhone: sender } });
}

export function updateUserForSaveUrl(
  db: Prisma.TransactionClient,
  actorId: string,
  url: URL | null,
) {
  return db.user.update({
    where: { id: actorId },
    data: { whatsappInvitationUrl: url?.href ?? null },
  });
}
