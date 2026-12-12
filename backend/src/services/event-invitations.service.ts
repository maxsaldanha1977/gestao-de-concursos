import * as eventInvitationsRepository from "../repositories/event-invitations.repository";
import { ConfirmEventInvitationDto } from "../models/team.dto";
import { Db } from "../repositories/database.repository";
import { Injectable, NotFoundException } from "@nestjs/common";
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
      !invitation.participant.active ||
      invitation.participant.role !== "PARTICIPANTE" ||
      invitation.expiresAt.getTime() <= Date.now()
    )
      throw new NotFoundException("Convite inválido ou expirado.");
    return { event: invitation.event, confirmed: !!invitation.acceptedAt };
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
          await eventInvitationsRepository.upsertParticipationForConfirm(tx, eventId, userId);
        } else {
          const alreadyConfirmed = await eventInvitationsRepository.findAcceptedInvitation(
            tx,
            tokenHash,
          );
          if (!alreadyConfirmed) throw new NotFoundException("Convite inválido ou expirado.");
        }
      }
      return { confirmed: true };
    });
  }
}
