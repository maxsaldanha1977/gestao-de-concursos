import { Prisma } from "@prisma/client";

export const boardAccountFields = {
  id: true,
  name: true,
  email: true,
  phone: true,
} satisfies Prisma.UserSelect;
