import { noticeAssignments, noticeFunction } from "./notice-assignment";
import { EventReminderSettingsDto, EventNoticeDto } from "../models/notices.dto";
import type { EventNoticeType } from "../models/notices.model";
import { Prisma } from "@prisma/client";

export function findFirstEventForOwnedEvent(
  db: Prisma.TransactionClient,
  eventId: string,
  user: { role: string; sub: string },
) {
  return db.event.findFirst({
    where: { id: eventId, coordinatorId: user.sub },
    select: {
      id: true,
      name: true,
      assistants: { select: { userId: true, function: noticeFunction } },
      date: true,
      operationStatus: true,
      onlineTraining: true,
      trainingLink: true,
      noticeMessages: true,
      scheduleDetails: true,
      teamArrival: true,
      coordinator: { select: { name: true, whatsappSenderPhone: true, registrationInvite: true } },
    },
  });
}

export function updateEventForSaveMessages(
  db: Prisma.TransactionClient,
  eventId: string,
  messages: Record<EventNoticeType, string>,
  registrationInvite?: string,
) {
  return db.event.update({
    where: { id: eventId },
    data: {
      noticeMessages: messages,
      ...(registrationInvite !== undefined && {
        coordinator: { update: { registrationInvite } },
      }),
    },
    select: { id: true },
  });
}

export function updateEventForUpdateReminder(
  db: Prisma.TransactionClient,
  eventId: string,
  dto: EventReminderSettingsDto,
) {
  return db.event.update({
    where: { id: eventId },
    data: { rsvpLeadDays: dto.rsvpLeadDays },
    select: { rsvpLeadDays: true },
  });
}

export function findFirstUserForSend(db: Prisma.TransactionClient) {
  return db.user.findFirst({ where: { role: "MASTER" }, select: { whatsappInvitationUrl: true } });
}

export function listParticipationForSend(
  db: Prisma.TransactionClient,
  eventId: string,
  dto: EventNoticeDto,
  ids: string[],
) {
  return db.participation.findMany({
    where: { eventId, ...(!dto.all ? { userId: { in: ids } } : {}) },
    select: {
      id: true,
      userId: true,
      rsvpConfirmedFor: true,
      rsvpDeclinedFor: true,
      invitedFunction: noticeFunction, assignments: noticeAssignments,
      user: { select: { name: true, phone: true, active: true } },
    },
  });
}

export function updateManyParticipationForSend(
  db: Prisma.TransactionClient,
  member: { id: string },
  event: {
    id: string;
    name: string;
    coordinator: { name: string; whatsappSenderPhone: string | null };
    date: Date | null;
    noticeMessages: Prisma.JsonValue;
    onlineTraining: boolean;
    trainingLink: string | null;
    operationStatus: string;
  },
  day: string | undefined,
) {
  return db.participation.updateMany({
    where: { id: member.id, event: { date: event.date, operationStatus: "NAO_INICIADO" } },
    data: { rsvpSentFor: new Date(day!) },
  });
}

export function recordNoticeResult(db: Prisma.TransactionClient, eventId: string, type: string, sent: number, total: number, all: boolean) {
  return db.event.update({
    where: { id: eventId },
    data: { lastNoticeResult: { type, sent, total, all } },
    select: { id: true },
  });
}
