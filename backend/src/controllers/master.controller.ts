import type { AuthenticatedRequest } from "../models/session.model";
import { AuthGuard } from "../middlewares/auth.guard";
import { Controller, UseGuards, Req, Body, Param } from "@nestjs/common";
import { CreateBoardAccountDto } from "../models/board.dto";
import { CreateCoordinatorDto, UpdateCoordinatorDto } from "../models/master.dto";
import { MasterCredentialUpdateDto } from "../models/auth.dto";
import { MasterService } from "../services/master.service";
import { masterRoutes } from "../routes/master.routes";

@Controller(masterRoutes.base)
@UseGuards(AuthGuard)
export class MasterController {
  constructor(private readonly service: MasterService) {}

  @masterRoutes.listBoardMembers
  listBoardMembers(@Req() r: AuthenticatedRequest) {
    return this.service.listBoardMembers(r.user);
  }

  @masterRoutes.createBoardMember
  async createBoardMember(@Req() r: AuthenticatedRequest, @Body() body: CreateBoardAccountDto) {
    return this.service.createBoardMember(r.user, body);
  }

  @masterRoutes.updateBoardMember
  updateBoardMember(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() body: CreateBoardAccountDto,
  ) {
    return this.service.updateBoardMember(r.user, id, body);
  }

  @masterRoutes.deleteBoardMember
  deleteBoardMember(@Req() r: AuthenticatedRequest, @Param("id") id: string) {
    return this.service.deleteBoardMember(r.user, id);
  }

  @masterRoutes.updateMasterCredentials async updateMasterCredentials(
    @Req() r: AuthenticatedRequest,
    @Body() d: MasterCredentialUpdateDto,
  ) {
    return this.service.updateMasterCredentials(r.user, d);
  }

  @masterRoutes.createCoordinator async createCoordinator(
    @Req() r: AuthenticatedRequest,
    @Body() d: CreateCoordinatorDto,
  ) {
    return this.service.createCoordinator(r.user, d);
  }

  @masterRoutes.coordinators async coordinators(@Req() r: AuthenticatedRequest) {
    return this.service.coordinators(r.user);
  }

  @masterRoutes.updateCoordinator async updateCoordinator(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() b: UpdateCoordinatorDto,
  ) {
    return this.service.updateCoordinator(r.user, id, b);
  }

  @masterRoutes.markInvoicePaid async markInvoicePaid(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("invoiceId") invoiceId: string,
    @Body() b: any,
  ) {
    return this.service.markInvoicePaid(r.user, id, invoiceId, b);
  }

  @masterRoutes.createInvoice async createInvoice(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    return this.service.createInvoice(r.user, id, b);
  }

  @masterRoutes.deleteCoordinator async deleteCoordinator(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
  ) {
    return this.service.deleteCoordinator(r.user, id);
  }

  @masterRoutes.logs async logs(@Req() r: AuthenticatedRequest) {
    return this.service.logs(r.user);
  }
}
