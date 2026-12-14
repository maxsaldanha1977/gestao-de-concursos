import { ensureParticipation } from "../repositories/team.repository";
import { publicForm } from "../utils/google-forms";
import * as eventInvitationsRepository from "../repositories/event-invitations.repository";
import { ConfirmEventInvitationDto } from "../models/team.dto";
import { findFirstJobFunctionForAssign } from "../repositories/event-functions.repository";
import { noticeFields } from "../utils/notices";
import { Db } from "../repositories/database.repository";
import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { createHash } from "node:crypto";

@Injectable()
export class EventInvitationsService {
  constructor(private db: Db) {}

  async preview(dto: ConfirmEventInvitationDto) {
    const invitation = await eventInvitationsRepository.findEventParticipantInvitationForPreview(
      this.db,
      dto,
    );
    if (
      !invitation ||
      invitation.event.operationStatus === "ENCERRADO" ||
      !invitation.participant.active ||
      invitation.participant.role !== "PARTICIPANTE" ||
      invitation.expiresAt.getTime() <= Date.now()
    )
      throw new NotFoundException("Convite inválido ou expirado.");
    const { coordinator, operationStatus, ...event } = invitation.event;
    const registrationUrl = publicForm(coordinator.participantRegistrationFormUrl);
    return {
      event, offer: invitation.offer, confirmed: !!invitation.acceptedAt,
      hasRegistrationForm: !!registrationUrl,
      ...(invitation.acceptedAt && registrationUrl ? { registrationUrl } : {}),
    };
  }

  async confirm(dto: ConfirmEventInvitationDto) {
    const tokenHash = createHash("sha256").update(dto.code).digest("hex");
    return this.db.$transaction(async (tx) => {
      const acceptedAt = new Date();
      const invitation =
        await eventInvitationsRepository.findFirstEventParticipantInvitationForConfirm(
          tx,
          tokenHash,
          acceptedAt,
        );
      if (!invitation) throw new NotFoundException("Convite inválido ou expirado.");
      if (!invitation.acceptedAt) {
        const claimed =
          await eventInvitationsRepository.updateManyEventParticipantInvitationForConfirm(
            tx,
            tokenHash,
            acceptedAt,
          );
        if (claimed.count) {
          const { eventId, participantId: userId } = invitation;
          const offer = invitation.offer as { functionId: string; funcao: string; valorFuncao: string } | null;
          if (offer) {
            const job = await findFirstJobFunctionForAssign(tx, offer, eventId);
            if (!job || job.name !== offer.funcao ||
              noticeFields({ date: null }, [{ function: job }]).valorFuncao !== offer.valorFuncao)
              throw new ConflictException("A função ou o valor mudou. Solicite um novo convite à coordenação.");
          }
          await ensureParticipation(tx, eventId, userId, offer?.functionId);
        } else {
          const alreadyConfirmed = await eventInvitationsRepository.findAcceptedInvitation(
            tx,
            tokenHash,
          );
          if (!alreadyConfirmed) throw new NotFoundException("Convite inválido ou expirado.");
        }
      }
      const registrationUrl = publicForm(invitation.event?.coordinator.participantRegistrationFormUrl);
      return { confirmed: true, ...(registrationUrl ? { registrationUrl } : {}) };
    });
  }
}
