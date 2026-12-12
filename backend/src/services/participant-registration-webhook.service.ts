import * as participantRegistrationWebhookRepository from "../repositories/participant-registration-webhook.repository";
import { Db } from "../repositories/database.repository";
import { Injectable, NotFoundException } from "@nestjs/common";
import { ParticipantFormSubmissionDto } from "../models/participants.dto";
import { ParticipantRegistrationService } from "./participant-registration.service";

@Injectable()
export class ParticipantRegistrationWebhookService {
  constructor(
    private db: Db,
    private registrations: ParticipantRegistrationService,
  ) {}

  async submit(coordinatorId: string | undefined, d: ParticipantFormSubmissionDto) {
    const coordinatorEmail = d.coordinatorEmail.trim().toLowerCase();
    const coordinator = await participantRegistrationWebhookRepository.findFirstUserForSubmit(
      this.db,
      coordinatorId,
      coordinatorEmail,
    );
    if (!coordinator)
      throw new NotFoundException("Não foi encontrado um coordenador ativo com esse e-mail.");
    return this.registrations.acceptForCoordinator(coordinator.id, d);
  }
}
