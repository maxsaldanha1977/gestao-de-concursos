const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" });

export function isAttendanceDay(event: {
  date?: string | null;
  scheduleDetails?: { additionalDays?: { date: string }[] } | null;
}, now = new Date()) {
  const today = calendar.format(now);
  return !!event.date && (event.date.slice(0, 10) === today ||
    (event.scheduleDetails?.additionalDays ?? []).some(day => day.date === today));
}

export function attendanceGroups<T extends { attendance?: string | null }>(members: readonly T[]) {
  const present: T[] = [];
  const absent: T[] = [];
  for (const member of members) {
    if (member.attendance === "FALTOU") absent.push(member);
    else present.push(member);
  }
  return { present, absent };
}
