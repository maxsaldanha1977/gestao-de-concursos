import { AttendanceChangesService } from "../services/attendance-changes.service";
import type { AuthenticatedRequest } from "../models/session.model";
import { AuthGuard } from "../middlewares/auth.guard";
import type { ServerResponse } from "node:http";
import { defaultIfEmpty, fromEvent, takeUntil } from "rxjs";
import { Controller, UseGuards, Req, Header } from "@nestjs/common";
import { DashboardService } from "../services/dashboard.service";
import { dashboardRoutes } from "../routes/dashboard.routes";

@Controller(dashboardRoutes.base)
@UseGuards(AuthGuard)
export class DashboardController {
  constructor(
    private readonly service: DashboardService,
    private readonly changes: AttendanceChangesService,
  ) {}

  @dashboardRoutes.absences async absences(@Req() r: AuthenticatedRequest) {
    return this.service.absences(r.user);
  }

  @dashboardRoutes.me async me(@Req() r: AuthenticatedRequest) {
    return this.service.me(r.user);
  }

  @dashboardRoutes.attendanceChanges
  @Header("Cache-Control", "no-store")
  attendanceChanges(@Req() r: AuthenticatedRequest & { res: ServerResponse }) {
    return this.changes.wait(r.user.sub).pipe(
      takeUntil(fromEvent(r.res, "close")),
      defaultIfEmpty({ changed: false }),
    );
  }
}
