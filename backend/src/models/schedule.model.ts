export type ScheduledEvent = {
  date: Date | null;
  scheduleDetails?: unknown;
  teamArrival?: string | null;
  teamDeparture?: string | null;
  entryTime?: string | null;
  exitNormal?: string | null;
  exitExtra?: string | null;
};
