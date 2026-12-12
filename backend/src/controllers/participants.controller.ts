import type { AuthenticatedRequest } from "../models/session.model";
import { AuthGuard } from "../middlewares/auth.guard";
import { Controller, UseGuards, Req, Body, Param } from "@nestjs/common";
import { CoordinatorParticipantDto } from "../models/participants.dto";
import { ParticipantsService } from "../services/participants.service";
import { participantsRoutes } from "../routes/participants.routes";

@Controller(participantsRoutes.base)
@UseGuards(AuthGuard)
export class ParticipantsController {
  constructor(private readonly service: ParticipantsService) {}

  @participantsRoutes.list async list(@Req() r: AuthenticatedRequest) {
    return this.service.list(r.user);
  }

  @participantsRoutes.directory async directory(@Req() r: AuthenticatedRequest) {
    return this.service.directory(r.user);
  }

  @participantsRoutes.registrationRequests async registrationRequests(
    @Req() r: AuthenticatedRequest,
  ) {
    return this.service.registrationRequests(r.user);
  }

  @participantsRoutes.create async create(
    @Req() r: AuthenticatedRequest,
    @Body() d: CoordinatorParticipantDto,
  ) {
    return this.service.create(r.user, d);
  }

  @participantsRoutes.update async update(
    @Req() r: AuthenticatedRequest,
    @Param("participantId") participantId: string,
    @Body() d: CoordinatorParticipantDto,
  ) {
    return this.service.update(r.user, participantId, d);
  }

  @participantsRoutes.remove async remove(
    @Req() r: AuthenticatedRequest,
    @Param("participantId") participantId: string,
  ) {
    return this.service.remove(r.user, participantId);
  }

  @participantsRoutes.approveRegistrationRequest
  async approveRegistrationRequest(
    @Req() r: AuthenticatedRequest,
    @Param("requestId") requestId: string,
  ) {
    return this.service.approveRegistrationRequest(r.user, requestId);
  }

  @participantsRoutes.rejectRegistrationRequest
  async rejectRegistrationRequest(
    @Req() r: AuthenticatedRequest,
    @Param("requestId") requestId: string,
  ) {
    return this.service.rejectRegistrationRequest(r.user, requestId);
  }

  @participantsRoutes.retryRegistrationNotification
  async retryRegistrationNotification(
    @Req() r: AuthenticatedRequest,
    @Param("requestId") requestId: string,
  ) {
    return this.service.retryRegistrationNotification(r.user, requestId);
  }

  @participantsRoutes.retryRegistrationCredentials
  async retryRegistrationCredentials(
    @Req() r: AuthenticatedRequest,
    @Param("requestId") requestId: string,
  ) {
    return this.service.retryRegistrationCredentials(r.user, requestId);
  }
}
