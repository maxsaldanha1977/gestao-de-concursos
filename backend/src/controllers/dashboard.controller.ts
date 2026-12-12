import type { AuthenticatedRequest } from "../models/session.model";
import { AuthGuard } from "../middlewares/auth.guard";
import { Controller, UseGuards, Req } from "@nestjs/common";
import { DashboardService } from "../services/dashboard.service";
import { dashboardRoutes } from "../routes/dashboard.routes";

@Controller(dashboardRoutes.base)
@UseGuards(AuthGuard)
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @dashboardRoutes.absences async absences(@Req() r: AuthenticatedRequest) {
    return this.service.absences(r.user);
  }

  @dashboardRoutes.me async me(@Req() r: AuthenticatedRequest) {
    return this.service.me(r.user);
  }
}
