import { Get, Post, Put, Patch, Delete } from "@nestjs/common";

export const masterRoutes = {
  base: "master",
  listBoardMembers: Get("board-members"),
  createBoardMember: Post("board-members"),
  updateBoardMember: Put("board-members/:id"),
  deleteBoardMember: Delete("board-members/:id"),
  updateMasterCredentials: Patch("credentials"),
  createCoordinator: Post("coordinators"),
  coordinators: Get("coordinators"),
  updateCoordinator: Patch("coordinators/:id"),
  markInvoicePaid: Post("coordinators/:id/invoices/:invoiceId/paid"),
  createInvoice: Post("coordinators/:id/invoices"),
  deleteCoordinator: Delete("coordinators/:id"),
  logs: Get("logs"),
} as const;
