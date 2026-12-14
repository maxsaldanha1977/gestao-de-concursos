export const noticeFunction = { select: { name: true, payAmount: true } } as const;
export const noticeAssignments = {
  select: { function: noticeFunction },
} as const;
