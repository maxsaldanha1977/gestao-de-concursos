import type { AuthenticatedRequest } from "../models/session.model";
import { AuthGuard } from "../middlewares/auth.guard";
import { Controller, UseGuards, Req, Param, Body } from "@nestjs/common";
import { EventNoticesService } from "../services/event-notices.service";
import { NoticeMessagesDto, EventReminderSettingsDto, EventNoticeDto } from "../models/notices.dto";
import { eventNoticesRoutes } from "../routes/event-notices.routes";

@Controller(eventNoticesRoutes.base)
@UseGuards(AuthGuard)
export class EventNoticesController {
  constructor(private readonly service: EventNoticesService) {}

  @eventNoticesRoutes.getMessages
  async getMessages(@Req() r: AuthenticatedRequest, @Param("eventId") eventId: string) {
    return this.service.getMessages(r.user, eventId);
  }

  @eventNoticesRoutes.saveMessages
  async saveMessages(
    @Req() r: AuthenticatedRequest,
    @Param("eventId") eventId: string,
    @Body() dto: NoticeMessagesDto,
  ) {
    return this.service.saveMessages(r.user, eventId, dto);
  }

  @eventNoticesRoutes.updateReminder
  async updateReminder(
    @Req() r: AuthenticatedRequest,
    @Param("eventId") eventId: string,
    @Body() dto: EventReminderSettingsDto,
  ) {
    return this.service.updateReminder(r.user, eventId, dto);
  }

  @eventNoticesRoutes.send
  async send(
    @Req() r: AuthenticatedRequest,
    @Param("eventId") eventId: string,
    @Body() dto: EventNoticeDto,
  ) {
    return this.service.send(r.user, eventId, dto);
  }
}
