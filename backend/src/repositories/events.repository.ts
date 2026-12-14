import { AssignEventParticipantDto, UpdateEventParticipantDto } from "../models/team.dto";
import { EventDto, EventScheduleDetailsDto } from "../models/events.dto";
import { InviteEventParticipantDto } from "../models/invitation.dto";
import { Prisma, $Enums } from "@prisma/client";

export function listOrganizerNames(db: Prisma.TransactionClient, actorId: string) {
  return db.event.findMany({
    where: { coordinatorId: actorId, organizer: { not: null } },
    select: { organizer: true },
    distinct: ["organizer"],
  });
}

export function listVisibleEvents(db: Prisma.TransactionClient, actorId: string) {
  return db.event.findMany({
    where: {
      OR: [
        { coordinatorId: actorId },
        { assistants: { some: { userId: actorId } } },
        { participations: { some: { userId: actorId } } },
      ],
    },
    include: {
      coordinator: { select: { name: true } },
      boardMembers: {
        where: { event: { coordinatorId: actorId } },
        select: { user: { select: { id: true, name: true, phone: true } } },
        orderBy: { user: { name: "asc" } },
      },
      assistants: {
        include: {
          user: { select: { id: true, name: true } },
          floor: { include: { venue: true, building: true } },
          floorAssignments: {
            include: { floor: { include: { venue: true, building: true } } },
          },
        },
      },
      venues: {
        include: {
          floors: {
            include: {
              spaces: true,
              sectors: {
                include: { spaces: true },
              },
            },
          },
          buildings: {
            include: {
              floors: {
                include: {
                  spaces: true,
                  sectors: {
                    include: { spaces: true },
                  },
                },
              },
            },
          },
        },
      },
      participations: {
        include: {
          invitedFunction: { select: { id: true, name: true, payAmount: true } },
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              cpf: true,
              phone: true,
              pixKey: true,
              pixKeyType: true,
              deletionRequestedAt: true,
            },
          },
          paymentReceipt: true,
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
      },
      checklist: true,
      mailbags: { select: { checks: { select: { stage: true } } } },
      coordinationPhases: { orderBy: [{ position: "asc" }, { id: "asc" }] },
      coordinationSteps: { orderBy: [{ createdAt: "asc" }, { key: "asc" }] },
      functions: {
        include: { coordinatorFunction: true },
      },
    },
    orderBy: { date: "desc" },
  });
}

export function createEvent(
  db: Prisma.TransactionClient,
  rest: Omit<EventDto, "date" | "paymentDate" | "scheduleDetails" | "rsvpLeadDays">,
  rsvpLeadDays: number | undefined,
  exam: { date: Date | null; schedule: EventScheduleDetailsDto | undefined },
  paymentDate: string | undefined,
  actorId: string,
  coordinatorFunctions: {
    id: string;
    name: string;
    active: boolean;
    coordinatorId: string;
    spaceType: $Enums.CoordinatorFunctionSpaceType;
  }[],
) {
  return db.event.create({
    data: {
      ...rest,
      rsvpLeadDays: rsvpLeadDays ?? undefined,
      scheduleDetails: exam.schedule ? JSON.parse(JSON.stringify(exam.schedule)) : undefined,
      date: exam.date ?? undefined,
      paymentDate: paymentDate ? new Date(paymentDate) : undefined,
      coordinatorId: actorId,
      functions: {
        create: coordinatorFunctions
          .filter((jobFunction) => jobFunction.active)
          .map((jobFunction) => ({
            name: jobFunction.name,
            coordinatorFunctionId: jobFunction.id,
          })),
      },
    },
  });
}

export function findFirstEventForUpdate(db: Prisma.TransactionClient, id: string, actorId: string) {
  return db.event.findFirst({
    where: { id, coordinatorId: actorId },
  });
}

export function updateEvent(
  db: Prisma.TransactionClient,
  id: string,
  rest: Omit<EventDto, "date" | "paymentDate" | "scheduleDetails" | "rsvpLeadDays">,
  rsvpLeadDays: number | undefined,
  exam: { date: Date | null; schedule: EventScheduleDetailsDto | undefined },
  paymentDate: string | undefined,
) {
  return db.event.update({
    where: { id },
    data: {
      ...rest,
      rsvpLeadDays: rsvpLeadDays ?? undefined,
      scheduleDetails: exam.schedule ? JSON.parse(JSON.stringify(exam.schedule)) : undefined,
      date: exam.date,
      paymentDate: paymentDate ? new Date(paymentDate) : null,
    },
  });
}

export function findFirstEventForSetCoordinatorSpace(
  db: Prisma.TransactionClient,
  id: string,
  actorId: string,
) {
  return db.event.findFirst({
    where: { id, coordinatorId: actorId },
    select: { id: true },
  });
}

export function updateEventForSetCoordinatorSpace(
  db: Prisma.TransactionClient,
  id: string,
  space: { id: string },
) {
  return db.event.update({
    where: { id },
    data: { coordinatorSpaceId: space.id },
    select: { id: true, coordinatorSpaceId: true },
  });
}

export function findFirstEventForRemove(db: Prisma.TransactionClient, id: string, actorId: string) {
  return db.event.findFirst({
    where: { id, coordinatorId: actorId },
  });
}

export function deleteEventForRemove(db: Prisma.TransactionClient, id: string) {
  return db.event.delete({ where: { id } });
}

export function findFirstCoordinatorFunctionForAddFunction(
  db: Prisma.TransactionClient,
  coordinatorFunctionId: string,
  event: { coordinatorId: string },
) {
  return db.coordinatorFunction.findFirst({
    where: {
      id: coordinatorFunctionId,
      coordinatorId: event.coordinatorId,
      active: true,
    },
  });
}

export function findFirstUserForInviteParticipant(
  db: Prisma.TransactionClient,
  dto: InviteEventParticipantDto,
) {
  return db.user.findFirst({
    where: { id: dto.participantId, role: "PARTICIPANTE", active: true },
    select: { phone: true, name: true },
  });
}

export function findCoordinatorParticipantForInviteParticipant(
  db: Prisma.TransactionClient,
  actorId: string,
  participantId: string,
) {
  return db.coordinatorParticipant.findUnique({
    where: { coordinatorId_participantId: { coordinatorId: actorId, participantId } },
    select: { participantId: true },
  });
}

export function requireUserForInviteParticipant(db: Prisma.TransactionClient, actorId: string) {
  return db.user.findUniqueOrThrow({
    where: { id: actorId },
    select: { name: true, phone: true, whatsappSenderPhone: true },
  });
}

export function findMasterInvitationUrl(db: Prisma.TransactionClient) {
  return db.user.findFirst({
    where: { role: "MASTER" },
    select: { whatsappInvitationUrl: true },
  });
}

export function updateManyEventParticipantInvitationForInviteParticipant(
  db: Prisma.TransactionClient,
  key: { eventId: string; participantId: string },
  now: Date,
  tokenHash: string,
  expiresAt: Date,
  offer: Prisma.InputJsonObject | null,
) {
  return db.eventParticipantInvitation.updateMany({
    where: { ...key, expiresAt: { lte: now } },
    data: { tokenHash, expiresAt, acceptedAt: null, offer: offer ?? Prisma.DbNull },
  });
}

export function createEventParticipantInvitationForInviteParticipant(
  db: Prisma.TransactionClient,
  key: { eventId: string; participantId: string },
  tokenHash: string,
  expiresAt: Date,
  offer: Prisma.InputJsonObject | null,
) {
  return db.eventParticipantInvitation.create({ data: { ...key, tokenHash, expiresAt, offer: offer ?? Prisma.DbNull } });
}

export function deleteManyEventParticipantInvitationForInviteParticipant(
  db: Prisma.TransactionClient,
  tokenHash: string,
) {
  return db.eventParticipantInvitation.deleteMany({ where: { tokenHash, acceptedAt: null } });
}

export function findFirstUserForAddParticipant(
  db: Prisma.TransactionClient,
  b: any,
  actorId: string,
) {
  return db.user.findFirst({
    where: {
      id: String(b.userId),
      role: "PARTICIPANTE",
      participantRosters: { some: { coordinatorId: actorId } },
    },
  });
}

export function findFirstUserForCreateParticipant(
  db: Prisma.TransactionClient,
  d: AssignEventParticipantDto,
  actorId: string,
  id: string,
) {
  return db.user.findFirst({
    where: {
      id: d.userId,
      role: "PARTICIPANTE",
      OR: [
        { participantRosters: { some: { coordinatorId: actorId } } },
        { participations: { some: { eventId: id } } },
      ],
    },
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

export function findFirstEventForAddAssistant(
  db: Prisma.TransactionClient,
  id: string,
  actorId: string,
) {
  return db.event.findFirst({
    where: { id, coordinatorId: actorId },
  });
}

export function findFirstEventForSetAssistantFloor(
  db: Prisma.TransactionClient,
  id: string,
  actorId: string,
) {
  return db.event.findFirst({
    where: { id, coordinatorId: actorId },
  });
}

export function findFirstEventForRemoveAssistant(
  db: Prisma.TransactionClient,
  id: string,
  actorId: string,
) {
  return db.event.findFirst({
    where: { id, coordinatorId: actorId },
  });
}

export function createNotificationDeliveryForRetryCredentials(
  db: Prisma.TransactionClient,
  id: string,
  userId: string,
) {
  return db.notificationDelivery.create({
    data: { eventId: id, userId, type: "CREDENTIALS", status: "PENDING" },
  });
}

export function updateUserForRetryCredentials(
  db: Prisma.TransactionClient,
  passwordHash: string,
  userId: string,
) {
  return db.user.update({
    where: { id: userId },
    data: {
      passwordHash,
      mustChangePassword: true,
    },
  });
}

export function updateNotificationDeliveryForRetryCredentials(
  db: Prisma.TransactionClient,
  log: { id: string },
) {
  return db.notificationDelivery.update({
    where: { id: log.id },
    data: { status: "SENT", attempts: 1, sentAt: new Date() },
  });
}

export function createAuditLogForRetryCredentials(
  db: Prisma.TransactionClient,
  actorId: string,
  userId: string,
  id: string,
) {
  return db.auditLog.create({
    data: {
      actorId: actorId,
      action: "PARTICIPANT_PASSWORD_RESET",
      targetType: "USER",
      targetId: userId,
      details: { eventId: id },
    },
  });
}

export function markCredentialsFailed(db: Prisma.TransactionClient, log: { id: string }, e: any) {
  return db.notificationDelivery.update({
    where: { id: log.id },
    data: {
      status: "FAILED",
      attempts: 1,
      lastError: String(e?.message || e).slice(0, 500),
    },
  });
}

export function findUserForUpdateParticipant(db: Prisma.TransactionClient, email: string) {
  return db.user.findUnique({ where: { email } });
}

export function findUserByCpfForUpdateParticipant(db: Prisma.TransactionClient, cpf: string) {
  return db.user.findUnique({ where: { cpf } });
}

export function updateUserForUpdateParticipant(
  db: Prisma.TransactionClient,
  userId: string,
  d: UpdateEventParticipantDto,
  email: string,
  cpf: string | null,
  pix: { pixKey: string | null; pixKeyType: string | null },
) {
  return db.user.update({
    where: { id: userId },
    data: {
      name: d.name.trim(),
      email,
      cpf,
      phone: String(d.phone || "").replace(/\D/g, "") || null,
      ...pix,
    },
  });
}

export function updateParticipantAccount(
  db: Prisma.TransactionClient,
  userId: string,
  d: UpdateEventParticipantDto,
  email: string,
  cpf: string | null,
  pix: { pixKey: string | null; pixKeyType: string | null },
) {
  return db.user.update({
    where: { id: userId },
    data: {
      name: d.name.trim(),
      email,
      cpf,
      phone: String(d.phone || "").replace(/\D/g, "") || null,
      ...pix,
    },
  });
}

export function requireEventForDashboard(db: Prisma.TransactionClient, id: string) {
  return db.event.findUniqueOrThrow({
    where: { id },
    include: {
      venues: {
        include: {
          buildings: {
            include: {
              floors: {
                include: {
                  spaces: {
                    include: {
                      assignments: true,
                      sector: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
      checklist: true,
      participations: {
        include: {
          invitedFunction: { select: { id: true, name: true, payAmount: true } },
          user: true,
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
      },
    },
  });
}

export function upsertPaymentReceiptForPayment(
  db: Prisma.TransactionClient,
  before: { id: string },
  receiptName: string,
  receiptType: string,
  receiptData: string,
) {
  return db.paymentReceipt.upsert({
    where: { participationId: before.id },
    create: {
      participationId: before.id,
      fileName: receiptName,
      mimeType: receiptType,
      data: receiptData,
    },
    update: {
      fileName: receiptName,
      mimeType: receiptType,
      data: receiptData,
      createdAt: new Date(),
    },
  });
}

export function createNotificationDeliveryForPayment(
  db: Prisma.TransactionClient,
  id: string,
  userId: string,
) {
  return db.notificationDelivery.create({
    data: { eventId: id, userId, type: "PAYMENT", status: "PENDING" },
    select: { id: true },
  });
}

export function findFirstNotificationDeliveryForRetryPaymentNotification(
  db: Prisma.TransactionClient,
  id: string,
  userId: string,
) {
  return db.notificationDelivery.findFirst({
    where: { eventId: id, userId, type: "PAYMENT" },
    orderBy: { createdAt: "desc" },
  });
}

export function updateNotificationDeliveryForRetryPaymentNotification(
  db: Prisma.TransactionClient,
  log: { id: string },
) {
  return db.notificationDelivery.update({
    where: { id: log.id },
    data: { status: "PENDING", lastError: null },
  });
}

export function createNotificationDeliveryForRetryPaymentNotification(
  db: Prisma.TransactionClient,
  id: string,
  userId: string,
) {
  return db.notificationDelivery.create({
    data: { eventId: id, userId, type: "PAYMENT", status: "PENDING" },
  });
}

export function findFirstEventForNotificationStatus(
  db: Prisma.TransactionClient,
  id: string,
  actorId: string,
) {
  return db.event.findFirst({
    where: { id, coordinatorId: actorId },
  });
}

export function listNotificationDeliveryForNotificationStatus(
  db: Prisma.TransactionClient,
  id: string,
) {
  return db.notificationDelivery.findMany({
    where: { eventId: id },
    select: {
      id: true,
      userId: true,
      type: true,
      status: true,
      attempts: true,
      lastError: true,
      createdAt: true,
      sentAt: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

export function requireEventForOpenEvent(db: Prisma.TransactionClient, id: string) {
  return db.event.findUniqueOrThrow({ where: { id } });
}

export function updateEventForOpenEvent(db: Prisma.TransactionClient, id: string) {
  return db.event.update({
    where: { id },
    data: { operationStatus: "EM_ANDAMENTO", openedAt: new Date() },
  });
}

export function requireEventForReopenEvent(db: Prisma.TransactionClient, id: string) {
  return db.event.findUniqueOrThrow({ where: { id } });
}

export function updateEventForReopenEvent(db: Prisma.TransactionClient, id: string) {
  return db.event.update({
    where: { id },
    data: { operationStatus: "NAO_INICIADO", openedAt: null, closedAt: null },
  });
}

export function requireEventForUpdateMailbagCheck(db: Prisma.TransactionClient, id: string) {
  return db.event.findUniqueOrThrow({ where: { id } });
}

export function requireEventForAddMailbag(db: Prisma.TransactionClient, id: string) {
  return db.event.findUniqueOrThrow({ where: { id } });
}

export function requireEventForCloseMailbagCheck(db: Prisma.TransactionClient, id: string) {
  return db.event.findUniqueOrThrow({ where: { id } });
}

export function requireEventForCloseEvent(db: Prisma.TransactionClient, id: string) {
  return db.event.findUniqueOrThrow({ where: { id } });
}

export function updateEventForCloseEvent(db: Prisma.TransactionClient, id: string) {
  return db.event.update({
    where: { id },
    data: { operationStatus: "ENCERRADO", closedAt: new Date() },
  });
}
