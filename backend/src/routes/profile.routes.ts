import { Get, Put, Patch } from "@nestjs/common";

export const profileRoutes = {
  base: "users/me",
  read: Get(),
  readRpaTemplate: Get("rpa-template"),
  updateRpaTemplate: Put("rpa-template"),
  update: Patch(),
} as const;
