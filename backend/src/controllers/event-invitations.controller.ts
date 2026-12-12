import { ConfirmEventInvitationDto } from "../models/team.dto";
import { Controller, Body } from "@nestjs/common";
import { EventInvitationsService } from "../services/event-invitations.service";
import { eventInvitationsRoutes } from "../routes/event-invitations.routes";

@Controller(eventInvitationsRoutes.base)
export class EventInvitationsController {
  constructor(private readonly service: EventInvitationsService) {}

  @eventInvitationsRoutes.preview
  async preview(@Body() dto: ConfirmEventInvitationDto) {
    return this.service.preview(dto);
  }

  @eventInvitationsRoutes.confirm
  async confirm(@Body() dto: ConfirmEventInvitationDto) {
    return this.service.confirm(dto);
  }
}
