import { BadRequestException } from "@nestjs/common";
import { EventScheduleDetailsDto } from "../models/events.dto";
import { ScheduledEvent } from "../models/schedule.model";

export function normalizeExamSchedule(
  date: string | undefined,
  schedule?: EventScheduleDetailsDto,
) {
  const primary = date ? new Date(date) : null;
  if (primary && !Number.isFinite(primary.getTime()))
    throw new BadRequestException("Informe uma data de prova válida.");
  const additional = schedule?.additionalDays ?? [];
  if (!additional.length) return { date: primary, schedule };
  if (!primary) throw new BadRequestException("Informe a primeira data de prova.");

  const days = [
    {
      date: primary.toISOString().slice(0, 10),
      morning: schedule?.morning,
      afternoon: schedule?.afternoon,
    },
    ...additional,
  ];
  const seen = new Set<string>();
  for (const day of days) {
    const parsed = new Date(`${day.date}T00:00:00.000Z`);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day.date)
      throw new BadRequestException("Informe datas de prova válidas.");
    if (seen.has(day.date))
      throw new BadRequestException("Cada data de prova deve ser informada uma única vez.");
    seen.add(day.date);
  }

  days.sort((first, second) => first.date.localeCompare(second.date));
  const [first, ...remaining] = days;
  return {
    date: new Date(first.date),
    schedule: {
      ...schedule,
      morning: first.morning,
      afternoon: first.afternoon,
      additionalDays: remaining,
    },
  };
}

export function scheduledEventDays(event: ScheduledEvent) {
  if (!event.date) return [];
  const schedule = event.scheduleDetails as EventScheduleDetailsDto | null;
  return [
    { date: event.date, schedule: schedule ?? null },
    ...(schedule?.additionalDays ?? []).map(({ date, morning, afternoon }) => ({
      date: new Date(date),
      schedule: { morning, afternoon },
    })),
  ];
}

export function timeInMinutes(value: unknown): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || ""));
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}

export function eventTimeRanges(
  event: ScheduledEvent,
  schedule: EventScheduleDetailsDto | null,
): Array<[number, number]> {
  const ranges = (["morning", "afternoon"] as const).flatMap((shiftName) => {
    const shift = schedule?.[shiftName];
    if (!shift) return [];
    const start =
      timeInMinutes(shift.teamArrival) ??
      timeInMinutes(shift.coordinatorArrival) ??
      timeInMinutes(shift.venueCheck) ??
      timeInMinutes(shift.gatesOpen) ??
      timeInMinutes(shift.examStart);
    const end =
      timeInMinutes(shift.examEndWithExtraTime) ??
      timeInMinutes(shift.examEndWithoutExtraTime) ??
      timeInMinutes(shift.exitWithQuestionBooklet) ??
      timeInMinutes(shift.exitWithoutQuestionBooklet);
    if (start === null && end === null) return [];
    const normalizedStart = start ?? 0;
    let normalizedEnd = end ?? 24 * 60;
    if (normalizedEnd <= normalizedStart) normalizedEnd += 24 * 60;
    return [[normalizedStart, normalizedEnd] as [number, number]];
  });
  if (ranges.length) return ranges;
  const start = timeInMinutes(event.teamArrival) ?? timeInMinutes(event.entryTime);
  const end =
    timeInMinutes(event.teamDeparture) ??
    timeInMinutes(event.exitExtra) ??
    timeInMinutes(event.exitNormal);
  if (start === null && end === null) return [[0, 24 * 60]];
  const normalizedStart = start ?? 0;
  let normalizedEnd = end ?? 24 * 60;
  if (normalizedEnd <= normalizedStart) normalizedEnd += 24 * 60;
  return [[normalizedStart, normalizedEnd]];
}

export function eventsOverlap(first: ScheduledEvent, second: ScheduledEvent): boolean {
  const secondDays = new Map(
    scheduledEventDays(second).map((day) => [day.date.toISOString().slice(0, 10), day.schedule]),
  );
  return scheduledEventDays(first).some(({ date, schedule }) => {
    const secondSchedule = secondDays.get(date.toISOString().slice(0, 10));
    if (secondSchedule === undefined) return false;
    return eventTimeRanges(first, schedule).some(([firstStart, firstEnd]) =>
      eventTimeRanges(second, secondSchedule).some(
        ([secondStart, secondEnd]) => firstStart < secondEnd && secondStart < firstEnd,
      ),
    );
  });
}
