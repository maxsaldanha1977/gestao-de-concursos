import { noticeAssignments, noticeFunction } from "./notice-assignment";
import { Prisma } from "@prisma/client";

export function findReminderWindows(db: Prisma.TransactionClient, today: string) {
  return db.$queryRaw<{ day: Date; leadDays: number }[]>`
    SELECT DISTINCT date_trunc('day', "date") AS day, "rsvpLeadDays" AS "leadDays"
    FROM "Event"
    WHERE "operationStatus" = 'NAO_INICIADO'
      AND "date"::date - ${today}::date = "rsvpLeadDays"
  `;
}

export function listParticipationForSendDueReminders(
  db: Prisma.TransactionClient,
  retry: ({ rsvpAttemptedAt: null } | { rsvpAttemptedAt: { lte: Date } })[],
  windows: { day: Date; leadDays: number }[],
) {
  return db.participation.findMany({
    where: {
      event: {
        operationStatus: "NAO_INICIADO",
        coordinator: { active: true, whatsappSenderPhone: { not: null } },
      },
      user: { active: true, role: "PARTICIPANTE", phone: { not: null } },
      AND: [
        { OR: retry },
        {
          OR: windows.map(({ day, leadDays }) => ({
            event: {
              date: { gte: day, lt: new Date(day.getTime() + 86_400_000) },
              rsvpLeadDays: leadDays,
            },
            AND: [{ OR: unsentFor(day) }, { OR: unconfirmedFor(day) }],
          })),
        },
      ],
    },
    select: {
      id: true,
      invitedFunction: noticeFunction, assignments: noticeAssignments,
      user: { select: { phone: true, name: true } },
      event: {
        select: {
          name: true,
          date: true,
          coordinatorId: true,
          rsvpLeadDays: true,
          noticeMessages: true,
          scheduleDetails: true,
          teamArrival: true,
          coordinator: { select: { name: true, whatsappSenderPhone: true } },
        },
      },
    },
    orderBy: [{ rsvpAttemptedAt: { sort: "asc", nulls: "first" } }, { id: "asc" }],
    take: 100,
  });
}

export function findFirstUserForSendDueReminders(db: Prisma.TransactionClient) {
  return db.user.findFirst({
    where: { role: "MASTER" },
    select: { whatsappInvitationUrl: true },
  });
}

export function updateManyParticipationForSendDueReminders(
  db: Prisma.TransactionClient,
  id: string,
  event: {
    name: string;
    coordinatorId: string;
    coordinator: { name: string; whatsappSenderPhone: string | null };
    date: Date | null;
    rsvpLeadDays: number;
    noticeMessages: Prisma.JsonValue;
  },
  user: { name: string; phone: string | null },
  eventDate: Date,
  retry: ({ rsvpAttemptedAt: null } | { rsvpAttemptedAt: { lte: Date } })[],
  now: Date,
) {
  return db.participation.updateMany({
    where: {
      id,
      event: {
        date: event.date,
        rsvpLeadDays: event.rsvpLeadDays,
        operationStatus: "NAO_INICIADO",
      },
      user: { active: true, phone: user.phone },
      AND: [{ OR: unsentFor(eventDate) }, { OR: unconfirmedFor(eventDate) }, { OR: retry }],
    },
    data: { rsvpAttemptedAt: now },
  });
}

export function finalizeReminderAttempt(
  db: Prisma.TransactionClient,
  id: string,
  now: Date,
  event: {
    name: string;
    coordinatorId: string;
    coordinator: { name: string; whatsappSenderPhone: string | null };
    date: Date | null;
    rsvpLeadDays: number;
    noticeMessages: Prisma.JsonValue;
  },
  eventDate: Date,
) {
  return db.participation.updateMany({
    where: { id, rsvpAttemptedAt: now, event: { date: event.date } },
    data: { rsvpSentFor: eventDate },
  });
}

export function findFirstParticipationForPreview(
  db: Prisma.TransactionClient,
  where: {
    id: string;
    event: { date: { gte: Date; lt: Date }; operationStatus: string };
    user: { active: true; role: "PARTICIPANTE" };
  },
) {
  return db.participation.findFirst({
    where,
    select: { event: { select: { name: true, date: true } }, rsvpConfirmedFor: true },
  });
}

export function findFirstParticipationForRespond(
  db: Prisma.TransactionClient,
  where: {
    id: string;
    event: { date: { gte: Date; lt: Date }; operationStatus: string };
    user: { active: true; role: "PARTICIPANTE" };
  },
) {
  return db.participation.findFirst({
    where,
    select: { id: true, userId: true, eventId: true },
  });
}

export function updateManyParticipationForRespond(
  db: Prisma.TransactionClient,
  where: {
    id: string;
    event: { date: { gte: Date; lt: Date }; operationStatus: string };
    user: { active: true; role: "PARTICIPANTE" };
  },
  day: Date,
) {
  return db.participation.updateMany({
    where: {
      ...where,
      OR: [{ rsvpConfirmedFor: null }, { rsvpConfirmedFor: { not: day } }],
    },
    data: { rsvpConfirmedFor: day },
  });
}

export function findConfirmedParticipation(
  db: Prisma.TransactionClient,
  where: {
    id: string;
    event: { date: { gte: Date; lt: Date }; operationStatus: string };
    user: { active: true; role: "PARTICIPANTE" };
  },
  day: Date,
) {
  return db.participation.findFirst({ where: { ...where, rsvpConfirmedFor: day } });
}

export function deleteManyEventAssistantForRespond(
  db: Prisma.TransactionClient,
  participation: { id: string; eventId: string; userId: string },
) {
  return db.eventAssistant.deleteMany({
    where: { eventId: participation.eventId, userId: participation.userId },
  });
}

export function deleteParticipationForRespond(
  db: Prisma.TransactionClient,
  participation: { id: string; eventId: string; userId: string },
) {
  return db.participation.delete({ where: { id: participation.id } });
}

export function listParticipationForTeam(db: Prisma.TransactionClient, eventId: string) {
  return db.participation.findMany({
    where: { eventId },
    select: { id: true, rsvpSentFor: true, rsvpConfirmedFor: true },
  });
}

function unsentFor(day: Date): Prisma.ParticipationWhereInput[] {
  return [{ rsvpSentFor: null }, { rsvpSentFor: { not: day } }];
}

function unconfirmedFor(day: Date): Prisma.ParticipationWhereInput[] {
  return [{ rsvpConfirmedFor: null }, { rsvpConfirmedFor: { not: day } }];
}
