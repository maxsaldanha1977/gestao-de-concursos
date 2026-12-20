export function attendanceGroups<T extends { attendance?: string | null }>(members: readonly T[]) {
  const present: T[] = [];
  const absent: T[] = [];
  for (const member of members) {
    if (member.attendance === "FALTOU") absent.push(member);
    else present.push(member);
  }
  return { present, absent };
}
