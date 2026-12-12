import { Prisma } from "@prisma/client";
import { hashParticipantFormToken } from "../utils/google-forms";

export function findFirstUserForCanActivate(db: Prisma.TransactionClient, supplied: string) {
  return db.user.findFirst({
    where: {
      participantFormTokenHash: hashParticipantFormToken(supplied),
      role: "COORDENADOR",
      active: true,
    },
    select: { id: true },
  });
}

export function countUserForCanActivate(db: Prisma.TransactionClient) {
  return db.user.count({
    where: { participantFormTokenHash: { not: null }, role: "COORDENADOR" },
  });
}
