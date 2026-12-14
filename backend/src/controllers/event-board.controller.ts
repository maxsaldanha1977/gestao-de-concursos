import type { AuthenticatedRequest } from "../models/session.model";
import { AuthGuard } from "../middlewares/auth.guard";
import { Controller, UseGuards, SetMetadata, Req, Param, Body, HttpCode } from "@nestjs/common";
import { CreateBoardAccountDto, EventBoardMemberDto } from "../models/board.dto";
import { EventBoardService } from "../services/event-board.service";
import { eventBoardRoutes } from "../routes/event-board.routes";

@Controller(eventBoardRoutes.base)
@UseGuards(AuthGuard)
export class EventBoardController {
  constructor(private readonly service: EventBoardService) {}

  @eventBoardRoutes.listBoardMembers
  listBoardMembers(@Req() r: AuthenticatedRequest) {
    return this.service.listBoardMembers(r.user);
  }

  @eventBoardRoutes.createBoardMember
  async createBoardMember(@Req() r: AuthenticatedRequest, @Body() body: CreateBoardAccountDto) {
    return this.service.createBoardMember(r.user, body);
  }

  @eventBoardRoutes.updateBoardMember
  updateBoardMember(
    @Req() r: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() body: CreateBoardAccountDto,
  ) {
    return this.service.updateBoardMember(r.user, id, body);
  }

  @eventBoardRoutes.deleteBoardMember
  deleteBoardMember(@Req() r: AuthenticatedRequest, @Param("id") id: string) {
    return this.service.deleteBoardMember(r.user, id);
  }

  @eventBoardRoutes.reports
  @SetMetadata("boardAccess", true)
  async reports(@Req() r: AuthenticatedRequest) {
    return this.service.reports(r.user);
  }

  @eventBoardRoutes.add
  async add(
    @Req() r: AuthenticatedRequest,
    @Param("id") eventId: string,
    @Body() body: EventBoardMemberDto,
  ) {
    return this.service.add(r.user, eventId, body);
  }

  @eventBoardRoutes.remove
  @HttpCode(204)
  async remove(
    @Req() r: AuthenticatedRequest,
    @Param("id") eventId: string,
    @Param("userId") userId: string,
  ) {
    return this.service.remove(r.user, eventId, userId);
  }
}
