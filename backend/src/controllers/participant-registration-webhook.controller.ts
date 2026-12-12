import { Controller, UseGuards, Req, Body } from "@nestjs/common";
import { ParticipantFormSubmissionDto } from "../models/participants.dto";
import { ParticipantFormWebhookGuard } from "../middlewares/participant-form-webhook.guard";
import { ParticipantRegistrationWebhookService } from "../services/participant-registration-webhook.service";
import { participantRegistrationWebhookRoutes } from "../routes/participant-registration-webhook.routes";

@Controller(participantRegistrationWebhookRoutes.base)
export class ParticipantRegistrationWebhookController {
  constructor(private readonly service: ParticipantRegistrationWebhookService) {}

  @participantRegistrationWebhookRoutes.submit
  @UseGuards(ParticipantFormWebhookGuard)
  async submit(
    @Req() r: { participantFormCoordinatorId?: string },
    @Body() d: ParticipantFormSubmissionDto,
  ) {
    return this.service.submit(r.participantFormCoordinatorId, d);
  }
}
