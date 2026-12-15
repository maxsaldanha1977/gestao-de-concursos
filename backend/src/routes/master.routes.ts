import { Get, Post, Patch, Delete } from "@nestjs/common";

export const masterRoutes = {
  base: "master",
  updateMasterCredentials: Patch("credentials"),
  registrations: Get("coordinator-registrations"),
  rejectRegistration: Delete("coordinator-registrations/:id"),
  createCoordinator: Post("coordinators"),
  coordinators: Get("coordinators"),
  updateCoordinator: Patch("coordinators/:id"),
  markInvoicePaid: Post("coordinators/:id/invoices/:invoiceId/paid"),
  createInvoice: Post("coordinators/:id/invoices"),
  deleteCoordinator: Delete("coordinators/:id"),
  logs: Get("logs"),
} as const;
