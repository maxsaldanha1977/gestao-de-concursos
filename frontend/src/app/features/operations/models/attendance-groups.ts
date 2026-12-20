export function attendanceGroups<T extends { attendance?: string | null }>(members: readonly T[]) {
  const present: T[] = [];
  const absent: T[] = [];
  const pending: T[] = [];
  for (const member of members) {
    if (member.attendance === "PRESENTE") present.push(member);
    else if (member.attendance === "FALTOU") absent.push(member);
    else pending.push(member);
  }
  return { present, absent, pending };
}
