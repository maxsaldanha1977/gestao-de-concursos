import type { AuthenticatedRequest } from "../models/session.model";
import { AuthGuard } from "../middlewares/auth.guard";
import { Controller, UseGuards, Req, Param, HttpCode, Body } from "@nestjs/common";
import { RsvpResponseService } from "../services/rsvp-response.service";
import { RsvpTokenDto, RsvpResponseDto } from "../models/notices.dto";
import { eventRsvpRoutes } from "../routes/event-rsvp.routes";

@Controller(eventRsvpRoutes.base)
export class EventRsvpController {
  constructor(private readonly service: RsvpResponseService) {}

  @eventRsvpRoutes.team
  @UseGuards(AuthGuard)
  async team(@Req() r: AuthenticatedRequest, @Param("eventId") eventId: string) {
    return this.service.team(r.user, eventId);
  }

  @eventRsvpRoutes.preview
  @HttpCode(200)
  preview(@Body() dto: RsvpTokenDto) {
    return this.service.preview(dto);
  }

  @eventRsvpRoutes.respond
  @HttpCode(200)
  respond(@Body() dto: RsvpResponseDto) {
    return this.service.respond(dto);
  }
}
