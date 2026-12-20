import { Get } from "@nestjs/common";

export const dashboardRoutes = {
  base: "dashboard",
  absences: Get("absences"),
  me: Get("me"),
  attendanceChanges: Get("attendance-changes"),
} as const;
