import { Prisma } from "@prisma/client";

export const contestHistorySelect = {
  name: true,
  date: true,
  coordinator: { select: { name: true } },
} satisfies Prisma.EventSelect;
