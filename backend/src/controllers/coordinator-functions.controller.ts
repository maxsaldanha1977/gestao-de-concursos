import type { AuthenticatedRequest } from "../models/session.model";
import { AuthGuard } from "../middlewares/auth.guard";
import { Controller, UseGuards, Req, Body, Param } from "@nestjs/common";
import { CoordinatorFunctionsService } from "../services/coordinator-functions.service";
import { coordinatorFunctionsRoutes } from "../routes/coordinator-functions.routes";

@Controller(coordinatorFunctionsRoutes.base)
@UseGuards(AuthGuard)
export class CoordinatorFunctionsController {
  constructor(private readonly service: CoordinatorFunctionsService) {}

  @coordinatorFunctionsRoutes.list async list(@Req() r: AuthenticatedRequest) {
    return this.service.list(r.user);
  }

  @coordinatorFunctionsRoutes.create async create(@Req() r: AuthenticatedRequest, @Body() b: any) {
    return this.service.create(r.user, b);
  }

  @coordinatorFunctionsRoutes.update async update(
    @Req() r: AuthenticatedRequest,
    @Param("functionId") functionId: string,
    @Body() b: any,
  ) {
    return this.service.update(r.user, functionId, b);
  }

  @coordinatorFunctionsRoutes.remove async remove(
    @Req() r: AuthenticatedRequest,
    @Param("functionId") functionId: string,
  ) {
    return this.service.remove(r.user, functionId);
  }
}
