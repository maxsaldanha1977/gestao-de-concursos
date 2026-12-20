import { normalizeWhatsApp } from "../utils/phone";
import { Prisma } from "@prisma/client";
import { ProfileDto } from "../models/profile.dto";

export function requireUserForRead(db: Prisma.TransactionClient, actorId: string, select: any) {
  return db.user.findUniqueOrThrow({
    where: { id: actorId },
    select,
  });
}

export function requireUserForReadRpaTemplate(db: Prisma.TransactionClient, actorId: string) {
  return db.user.findUniqueOrThrow({
    where: { id: actorId },
    select: { rpaTemplate: true },
  });
}

export function updateUserForUpdateRpaTemplate(
  db: Prisma.TransactionClient,
  actorId: string,
  rpaTemplate: {
    title: string;
    firstStatement: string;
    firstSignature: string;
    secondStatement: string;
    secondSignature: string;
  },
) {
  return db.user.update({
    where: { id: actorId },
    data: { rpaTemplate },
    select: { rpaTemplate: true },
  });
}

export function requireUserForUpdate(db: Prisma.TransactionClient, actorId: string) {
  return db.user.findUniqueOrThrow({
    where: { id: actorId },
    select: { phone: true, whatsappSenderPhone: true },
  });
}

export function updateUserForUpdate(
  db: Prisma.TransactionClient,
  actorId: string,
  actorRole: string,
  d: ProfileDto,
  pixKey: string,
  type: string,
  recoveryDestinationChanged: boolean,
) {
  return db.user.update({
    where: { id: actorId },
    data: {
      name: d.name.trim(),
      phone: normalizeWhatsApp(d.phone),
      ...(actorRole === "COORDENADOR" || actorRole === "MASTER" ? {} : {
        pixKey: pixKey || null,
        pixKeyType: pixKey ? type : null,
      }),
      ...(recoveryDestinationChanged
        ? { coordinatorRecoveryHash: null, coordinatorRecoveryExpiresAt: null }
        : {}),
    },
    select:
      actorRole === "MASTER"
        ? {
            id: true,
            name: true,
            email: true,
            role: true,
            deletionRequestedAt: true,
          }
        : {
            id: true,
            name: true,
            email: true,
            phone: true,
            ...(actorRole === "COORDENADOR" ? {} : { pixKey: true, pixKeyType: true }),
            role: true,
            deletionRequestedAt: true,
          },
  });
}
