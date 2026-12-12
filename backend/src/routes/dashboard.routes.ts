import { Get } from "@nestjs/common";

export const dashboardRoutes = {
  base: "dashboard",
  absences: Get("absences"),
  me: Get("me"),
} as const;
