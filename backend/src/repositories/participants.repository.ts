import { Prisma, $Enums } from "@prisma/client";
import { contestHistorySelect } from "../models/contest-history.model";

export function listCoordinatorParticipantForList(db: Prisma.TransactionClient, actorId: string) {
  return db.coordinatorParticipant.findMany({
    where: { coordinatorId: actorId },
    include: {
      participant: {
        select: {
          id: true,
          name: true,
          email: true,
          cpf: true,
          phone: true,
          pixKey: true,
          pixKeyType: true,
          participations: {
            where: { event: { coordinatorId: actorId } },
            select: {
              paymentDone: true,
              attendance: true,
              event: {
                select: { id: true, ...contestHistorySelect },
              },
            },
            orderBy: { event: { date: "desc" } },
          },
        },
      },
    },
    orderBy: { participant: { name: "asc" } },
  });
}

export function listUserForDirectory(db: Prisma.TransactionClient, coordinatorId: string) {
  return db.user.findMany({
    where: { role: "PARTICIPANTE", active: true },
    select: {
      id: true,
      name: true,
      _count: {
        select: { participations: { where: { event: { coordinatorId } } } },
      },
      participations: {
        where: { attendance: "PRESENTE" },
        select: { event: { select: { coordinatorId: true, ...contestHistorySelect } } },
        orderBy: { event: { date: "desc" } },
      },
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}

export function listParticipantRegistrationRequestForRegistrationRequests(
  db: Prisma.TransactionClient,
  actorId: string,
) {
  return db.participantRegistrationRequest.findMany({
    where: {
      coordinatorId: actorId,
      OR: [
        { status: "PENDING" },
        {
          status: "APPROVED",
          createdAccount: true,
          credentialEmailError: { not: null },
        },
      ],
    },
    select: {
      id: true,
      name: true,
      email: true,
      cpf: true,
      phone: true,
      status: true,
      createdAccount: true,
      coordinatorNotificationError: true,
      credentialEmailError: true,
      createdAt: true,
      participant: {
        select: { name: true, email: true, cpf: true, phone: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export function findUserForCreate(db: Prisma.TransactionClient, email: string) {
  return db.user.findUnique({ where: { email } });
}

export function findCoordinatorParticipantForCreate(
  db: Prisma.TransactionClient,
  actorId: string,
  existing: { id: string },
) {
  return db.coordinatorParticipant.findUnique({
    where: { coordinatorId_participantId: { coordinatorId: actorId, participantId: existing.id } },
    select: { participantId: true },
  });
}

export function findUserByCpfForCreate(db: Prisma.TransactionClient, cpf: string) {
  return db.user.findUnique({ where: { cpf } });
}

export function updateUserForCreate(
  db: Prisma.TransactionClient,
  existing: { id: string; cpf: string | null },
  name: string,
  cpf: string | null,
  phone: string | null,
  pix: { pixKey: string | null; pixKeyType: string | null },
) {
  return db.user.update({
    where: { id: existing.id },
    data: { name, cpf: cpf || existing.cpf, phone, ...pix },
  });
}

export function createUserForCreate(
  db: Prisma.TransactionClient,
  email: string,
  name: string,
  cpf: string | null,
  phone: string | null,
  pix: { pixKey: string | null; pixKeyType: string | null },
  passwordHash: string | undefined,
) {
  return db.user.create({
    data: {
      email,
      name,
      cpf,
      phone,
      ...pix,
      passwordHash: passwordHash!,
      role: "PARTICIPANTE",
      mustChangePassword: true,
    },
  });
}

export function upsertCoordinatorParticipantForCreate(
  db: Prisma.TransactionClient,
  actorId: string,
  user: { id: string },
) {
  return db.coordinatorParticipant.upsert({
    where: {
      coordinatorId_participantId: {
        coordinatorId: actorId,
        participantId: user.id,
      },
    },
    create: { coordinatorId: actorId, participantId: user.id },
    update: {},
  });
}

export function findCoordinatorParticipantForUpdate(
  db: Prisma.TransactionClient,
  actorId: string,
  participantId: string,
) {
  return db.coordinatorParticipant.findUnique({
    where: {
      coordinatorId_participantId: {
        coordinatorId: actorId,
        participantId,
      },
    },
  });
}

export function requireUserForUpdate(db: Prisma.TransactionClient, participantId: string) {
  return db.user.findUniqueOrThrow({
    where: { id: participantId },
    select: { cpf: true },
  });
}

export function findUserForUpdate(db: Prisma.TransactionClient, email: string) {
  return db.user.findUnique({ where: { email } });
}

export function findUserByCpfForUpdate(db: Prisma.TransactionClient, cpf: string) {
  return db.user.findUnique({ where: { cpf } });
}

export function updateUserForUpdate(
  db: Prisma.TransactionClient,
  participantId: string,
  name: string,
  email: string,
  cpf: string | null,
  phone: string | null,
  pix: { pixKey: string | null; pixKeyType: string | null },
) {
  return db.user.update({
    where: { id: participantId },
    data: { name, email, cpf, phone, ...pix },
    select: {
      id: true,
      name: true,
      email: true,
      cpf: true,
      phone: true,
      pixKey: true,
      pixKeyType: true,
    },
  });
}

export function deleteManyCoordinatorParticipantForRemove(
  db: Prisma.TransactionClient,
  actorId: string,
  participantId: string,
) {
  return db.coordinatorParticipant.deleteMany({
    where: { coordinatorId: actorId, participantId },
  });
}

export function updateManyParticipantRegistrationRequestForApproveRegistrationRequest(
  db: Prisma.TransactionClient,
  requestId: string,
  actorId: string,
) {
  return db.participantRegistrationRequest.updateMany({
    where: {
      id: requestId,
      coordinatorId: actorId,
      status: "PENDING",
    },
    data: { status: "APPROVED", reviewedAt: new Date() },
  });
}

export function requireParticipantRegistrationRequestForApproveRegistrationRequest(
  db: Prisma.TransactionClient,
  requestId: string,
) {
  return db.participantRegistrationRequest.findUniqueOrThrow({
    where: { id: requestId },
  });
}

export function findUserForApproveRegistrationRequest(db: Prisma.TransactionClient, email: string) {
  return db.user.findUnique({
    where: { email },
  });
}

export function findUserByCpfForApproveRegistrationRequest(
  db: Prisma.TransactionClient,
  cpf: string,
) {
  return db.user.findUnique({
    where: { cpf },
  });
}

export function updateUserForApproveRegistrationRequest(
  db: Prisma.TransactionClient,
  existing: { id: string },
  name: string,
  cpf: string,
  request: { phone: string | null },
  pix: { pixKey: string | null; pixKeyType: string | null },
) {
  return db.user.update({
    where: { id: existing.id },
    data: {
      name,
      cpf,
      phone: request.phone,
      ...pix,
    },
  });
}

export function createUserForApproveRegistrationRequest(
  db: Prisma.TransactionClient,
  passwordHash: string,
  name: string,
  email: string,
  cpf: string,
  request: { phone: string | null },
  pix: { pixKey: string | null; pixKeyType: string | null },
) {
  return db.user.create({
    data: {
      name,
      email,
      cpf,
      phone: request.phone,
      ...pix,
      passwordHash,
      role: "PARTICIPANTE",
      mustChangePassword: true,
    },
  });
}

export function upsertCoordinatorParticipantForApproveRegistrationRequest(
  db: Prisma.TransactionClient,
  actorId: string,
  user: { id: string },
) {
  return db.coordinatorParticipant.upsert({
    where: {
      coordinatorId_participantId: {
        coordinatorId: actorId,
        participantId: user.id,
      },
    },
    create: {
      coordinatorId: actorId,
      participantId: user.id,
    },
    update: {},
  });
}

export function updateParticipantRegistrationRequestForApproveRegistrationRequest(
  db: Prisma.TransactionClient,
  request: { id: string },
  user: { id: string },
  createdAccount: boolean,
) {
  return db.participantRegistrationRequest.update({
    where: { id: request.id },
    data: {
      participantId: user.id,
      createdAccount,
      name: null,
      email: null,
      cpf: null,
      phone: null,
      pixKey: null,
      pixKeyType: null,
      coordinatorNotificationError: null,
    },
  });
}

export function updateApprovalDelivery(db: Prisma.TransactionClient, requestId: string) {
  return db.participantRegistrationRequest.update({
    where: { id: requestId },
    data: { credentialEmailError: null },
  });
}

export function createAuditLogForApproveRegistrationRequest(
  db: Prisma.TransactionClient,
  actorId: string,
  requestId: string,
  approval: { user: { id: string } },
) {
  return db.auditLog.create({
    data: {
      actorId: actorId,
      action: "PARTICIPANT_REGISTRATION_APPROVED",
      targetType: "PARTICIPANT_REGISTRATION_REQUEST",
      targetId: requestId,
      details: { participantId: approval.user.id },
    },
  });
}

export function updateManyParticipantRegistrationRequestForRejectRegistrationRequest(
  db: Prisma.TransactionClient,
  requestId: string,
  actorId: string,
) {
  return db.participantRegistrationRequest.updateMany({
    where: {
      id: requestId,
      coordinatorId: actorId,
      status: "PENDING",
    },
    data: {
      status: "REJECTED",
      reviewedAt: new Date(),
      name: null,
      email: null,
      cpf: null,
      phone: null,
      pixKey: null,
      pixKeyType: null,
      coordinatorNotificationError: null,
    },
  });
}

export function createAuditLogForRejectRegistrationRequest(
  db: Prisma.TransactionClient,
  actorId: string,
  requestId: string,
) {
  return db.auditLog.create({
    data: {
      actorId: actorId,
      action: "PARTICIPANT_REGISTRATION_REJECTED",
      targetType: "PARTICIPANT_REGISTRATION_REQUEST",
      targetId: requestId,
    },
  });
}

export function findFirstParticipantRegistrationRequestForRetryRegistrationNotification(
  db: Prisma.TransactionClient,
  requestId: string,
  actorId: string,
) {
  return db.participantRegistrationRequest.findFirst({
    where: {
      id: requestId,
      coordinatorId: actorId,
      status: "PENDING",
    },
    include: {
      coordinator: { select: { name: true, email: true } },
    },
  });
}

export function updateParticipantRegistrationRequestForRetryRegistrationNotification(
  db: Prisma.TransactionClient,
  requestId: string,
) {
  return db.participantRegistrationRequest.update({
    where: { id: requestId },
    data: { coordinatorNotificationError: null },
  });
}

export function markNotificationRetryFailed(
  db: Prisma.TransactionClient,
  requestId: string,
  e: any,
) {
  return db.participantRegistrationRequest.update({
    where: { id: requestId },
    data: {
      coordinatorNotificationError: String(e?.message || e).slice(0, 500),
    },
  });
}

export function findFirstParticipantRegistrationRequestForRetryRegistrationCredentials(
  db: Prisma.TransactionClient,
  requestId: string,
  actorId: string,
) {
  return db.participantRegistrationRequest.findFirst({
    where: {
      id: requestId,
      coordinatorId: actorId,
      status: "APPROVED",
      createdAccount: true,
      participantId: { not: null },
    },
    include: {
      participant: { select: { id: true, name: true, email: true } },
    },
  });
}

export function findFirstEventAssistantForRetryRegistrationCredentials(
  db: Prisma.TransactionClient,
  participantId: string,
) {
  return db.eventAssistant.findFirst({
    where: { userId: participantId, event: { participations: { some: { userId: participantId } } } },
    select: { userId: true },
  });
}

export function updateUserForRetryRegistrationCredentials(
  db: Prisma.TransactionClient,
  passwordHash: string,
  participantId: string,
) {
  return db.user.update({
    where: { id: participantId },
    data: {
      passwordHash,
      mustChangePassword: true,
    },
  });
}

export function updateParticipantRegistrationRequestForRetryRegistrationCredentials(
  db: Prisma.TransactionClient,
  requestId: string,
) {
  return db.participantRegistrationRequest.update({
    where: { id: requestId },
    data: { credentialEmailError: null },
  });
}

export function createAuditLogForRetryRegistrationCredentials(
  db: Prisma.TransactionClient,
  actorId: string,
  requestId: string,
) {
  return db.auditLog.create({
    data: {
      actorId: actorId,
      action: "PARTICIPANT_REGISTRATION_CREDENTIALS_RETRIED",
      targetType: "PARTICIPANT_REGISTRATION_REQUEST",
      targetId: requestId,
    },
  });
}

export function markCredentialsRetryFailed(
  db: Prisma.TransactionClient,
  requestId: string,
  e: any,
) {
  return db.participantRegistrationRequest.update({
    where: { id: requestId },
    data: {
      credentialEmailError: String(e?.message || e).slice(0, 500),
    },
  });
}

export function findSharedParticipant(db: Prisma.TransactionClient, coordinatorId: string, participantId: string) {
  return db.user.findFirst({
    where: { id: participantId, OR: [
      { participantRosters: { some: { coordinatorId: { not: coordinatorId } } } },
      { participations: { some: { event: { coordinatorId: { not: coordinatorId } } } } },
    ] },
    select: { name: true, email: true, cpf: true, phone: true, pixKey: true, pixKeyType: true },
  });
}
