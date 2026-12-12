import type { SessionUser } from "../models/session.model";
import * as eventRsvpRepository from "../repositories/event-rsvp.repository";
import { AccessService } from "./access.service";
import { Db } from "../repositories/database.repository";
import { EventRsvpService } from "./event-rsvp.service";
import { Injectable } from "@nestjs/common";
import { RsvpTokenDto, RsvpResponseDto } from "../models/notices.dto";

@Injectable()
export class RsvpResponseService {
  constructor(
    private reminders: EventRsvpService,
    private api: AccessService,
    private db: Db,
  ) {}

  async team(actor: SessionUser, eventId: string) {
    await this.api.scoped(actor, eventId);
    return eventRsvpRepository.listParticipationForTeam(this.db, eventId);
  }

  preview(dto: RsvpTokenDto) {
    return this.reminders.preview(dto.code);
  }

  respond(dto: RsvpResponseDto) {
    return this.reminders.respond(dto.code, dto.confirmed);
  }
}
