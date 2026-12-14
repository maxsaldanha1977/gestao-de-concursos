import type { Routes } from "@angular/router";
import { sessionGuard } from "./core/guards/session.guard";

export const routes: Routes = [
  { path: "", pathMatch: "full", children: [] },
  { path: "dashboard", canMatch: [sessionGuard], loadChildren: () => import("./features/dashboard/dashboard.routes").then(m => m.routes) },
  { path: "board-report", canMatch: [sessionGuard], loadChildren: () => import("./features/board-report/board-report.routes").then(m => m.routes) },
  { path: "events/manage", canMatch: [sessionGuard], loadChildren: () => import("./features/operations/operations.routes").then(m => m.routes) },
  { path: "events", canMatch: [sessionGuard], loadChildren: () => import("./features/events/events.routes").then(m => m.routes) },
  { path: "functions", canMatch: [sessionGuard], loadChildren: () => import("./features/functions/functions.routes").then(m => m.routes) },
  { path: "participants", canMatch: [sessionGuard], loadChildren: () => import("./features/participants/participants.routes").then(m => m.routes) },
  { path: "payments", canMatch: [sessionGuard], loadChildren: () => import("./features/payments/payments.routes").then(m => m.routes) },
  { path: "profile", canMatch: [sessionGuard], loadChildren: () => import("./features/profile/profile.routes").then(m => m.routes) },
  { path: "operations", redirectTo: "events", pathMatch: "full" },
  { path: "admin", canMatch: [sessionGuard], loadChildren: () => import("./features/administration/administration.routes").then(m => m.routes) },
  { path: "master-coordinators", canMatch: [sessionGuard], loadChildren: () => import("./features/administration/administration.routes").then(m => m.routes) },
  { path: "board-members", canMatch: [sessionGuard], loadComponent: () => import("./features/board-report/pages/board-members.component").then(m => m.BoardMembersComponent) },
  { path: "master-logs", canMatch: [sessionGuard], loadChildren: () => import("./features/administration/administration.routes").then(m => m.routes) },
];
