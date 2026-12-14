import { Get, Post, Put, Delete } from "@nestjs/common";

export const eventBoardRoutes = {
  base: "banca",
  listBoardMembers: Get("board-members"),
  createBoardMember: Post("board-members"),
  updateBoardMember: Put("board-members/:id"),
  deleteBoardMember: Delete("board-members/:id"),
  reports: Get("events"),
  add: Post("events/:id/responsaveis"),
  remove: Delete("events/:id/responsaveis/:userId"),
} as const;
