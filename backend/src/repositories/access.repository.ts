import { LoginDto } from "../models/auth.dto";
import { Prisma, $Enums } from "@prisma/client";
import { randomBytes } from "node:crypto";
import {
  recoveryCooldownMs,
  recoveryValidityMs,
  consumedRecoveryPrefix,
} from "../config/recovery.config";

export function findFirstUserForSendCoordinatorRecovery(
  db: Prisma.TransactionClient,
  email: string,
) {
  return db.user.findFirst({
    where: { email, role: { in: ["COORDENADOR", "RESPONSAVEL_BANCA"] }, active: true },
    select: { id: true, phone: true, whatsappSenderPhone: true },
  });
}

export function reserveRecoveryRequest(
  db: Prisma.TransactionClient,
  user: { id: string; phone: string | null; whatsappSenderPhone: string | null },
  email: string,
  requestedAt: Date,
) {
  return db.user.updateMany({
    where: {
      id: user.id,
      active: true,
      email,
      phone: user.phone,
      OR: [
        { coordinatorRecoveryRequestedAt: null },
        {
          coordinatorRecoveryRequestedAt: {
            lte: new Date(requestedAt.getTime() - recoveryCooldownMs),
          },
        },
      ],
    },
    data: { coordinatorRecoveryRequestedAt: requestedAt },
  });
}

export function storeRecoveryHash(
  db: Prisma.TransactionClient,
  user: { id: string; phone: string | null; whatsappSenderPhone: string | null },
  email: string,
  requestedAt: Date,
  hash: string,
) {
  return db.user.updateMany({
    where: {
      id: user.id,
      active: true,
      email,
      phone: user.phone,
      coordinatorRecoveryRequestedAt: requestedAt,
    },
    data: {
      coordinatorRecoveryHash: hash,
      coordinatorRecoveryExpiresAt: new Date(Date.now() + recoveryValidityMs),
    },
  });
}

export function cancelRecovery(
  db: Prisma.TransactionClient,
  user: { id: string; phone: string | null; whatsappSenderPhone: string | null },
  hash: string,
) {
  return db.user.updateMany({
    where: { id: user.id, coordinatorRecoveryHash: hash },
    data: {
      coordinatorRecoveryHash: null,
      coordinatorRecoveryExpiresAt: null,
    },
  });
}

export function findUserForLogin(db: Prisma.TransactionClient, dto: LoginDto) {
  return db.user.findUnique({
    where: { email: dto.email.trim().toLowerCase() },
  });
}

export function updateManyUserForLogin(
  db: Prisma.TransactionClient,
  user: Pick<import("@prisma/client").User, "id" | "passwordHash" | "role">,
  hash: string,
) {
  return db.user.updateMany({
    where: {
      id: user.id,
      active: true,
      passwordHash: user.passwordHash,
      coordinatorRecoveryHash: hash,
      coordinatorRecoveryExpiresAt: { gt: new Date() },
    },
    data: {
      passwordHash: consumedRecoveryPrefix + hash,
      passwordSessionVersion: randomBytes(16).toString("hex"),
      mustChangePassword: true,
      coordinatorRecoveryHash: null,
      coordinatorRecoveryExpiresAt: null,
    },
  });
}

export function requireUserForLogin(
  db: Prisma.TransactionClient,
  user: Pick<import("@prisma/client").User, "id" | "passwordHash" | "role">,
) {
  return db.user.findUniqueOrThrow({ where: { id: user.id } });
}

export function findFirstEventAssistantForLogin(
  db: Prisma.TransactionClient,
  user: { id: string },
) {
  return db.eventAssistant.findFirst({
    where: { userId: user.id, event: { participations: { some: { userId: user.id } } } },
    select: { userId: true },
  });
}

export function requireUserForChangePassword(db: Prisma.TransactionClient, userId: string) {
  return db.user.findUniqueOrThrow({ where: { id: userId } });
}

export function updateManyUserForChangePassword(
  db: Prisma.TransactionClient,
  passwordHash: string,
  userId: string,
  user: Pick<import("@prisma/client").User, "id" | "passwordHash" | "role">,
) {
  return db.user.updateMany({
    where: { id: userId, passwordHash: user.passwordHash, mustChangePassword: true },
    data: {
      passwordHash,
      mustChangePassword: false,
      ...(user.role === "COORDENADOR" || user.role === "RESPONSAVEL_BANCA"
        ? {
            passwordSessionVersion: randomBytes(16).toString("hex"),
            coordinatorRecoveryHash: null,
            coordinatorRecoveryExpiresAt: null,
          }
        : {}),
    },
  });
}

export function requireUserForCompleteMasterSetup(db: Prisma.TransactionClient, userId: string) {
  return db.user.findUniqueOrThrow({
    where: { id: userId },
  });
}

export function findUserForCompleteMasterSetup(db: Prisma.TransactionClient, normalized: string) {
  return db.user.findUnique({ where: { email: normalized } });
}

export function updateUserForCompleteMasterSetup(
  db: Prisma.TransactionClient,
  passwordHash: string,
  userId: string,
  normalized: string,
) {
  return db.user.update({
    where: { id: userId },
    data: {
      email: normalized,
      passwordHash,
      mustChangePassword: false,
    },
  });
}

export function createAuditLogForCompleteMasterSetup(
  db: Prisma.TransactionClient,
  updated: { id: string },
) {
  return db.auditLog.create({
    data: {
      actorId: updated.id,
      action: "MASTER_INITIAL_CREDENTIALS_CHANGED",
      targetType: "USER",
      targetId: updated.id,
    },
  });
}

export function findFirstEventForScoped(db: Prisma.TransactionClient, eventId: string, user: any) {
  return db.event.findFirst({
    where: {
      id: eventId,
      OR: [{ coordinatorId: user.sub }, { assistants: { some: { userId: user.sub } }, participations: { some: { userId: user.sub } } }],
    },
  });
}

export function findActiveRecovery(db: Prisma.TransactionClient, id: string, hash: string) {
  return db.user.findFirst({
    where: {
      id, active: true, coordinatorRecoveryHash: hash,
      coordinatorRecoveryExpiresAt: { gt: new Date() },
    },
    select: { email: true, phone: true, coordinatorRecoveryExpiresAt: true },
  });
}
