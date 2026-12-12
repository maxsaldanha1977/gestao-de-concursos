import { Get, Post, Put, Delete } from "@nestjs/common";

export const coordinatorFunctionsRoutes = {
  base: "functions",
  list: Get(),
  create: Post(),
  update: Put(":functionId"),
  remove: Delete(":functionId"),
} as const;
