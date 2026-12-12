import { Get, Post, Delete } from "@nestjs/common";

export const eventBoardRoutes = {
  base: "banca/events",
  reports: Get(),
  add: Post(":id/responsaveis"),
  remove: Delete(":id/responsaveis/:userId"),
} as const;
