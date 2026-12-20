import { defaultRegistrationInvite } from "../models/notices.model";
import type { SessionUser } from "../models/session.model";
import * as eventNoticesRepository from "../repositories/event-notices.repository";
import { Db } from "../repositories/database.repository";
import { EventRsvpService } from "./event-rsvp.service";
import { Injectable, ForbiddenException, BadRequestException } from "@nestjs/common";
import { NoticeMessagesDto, EventReminderSettingsDto, EventNoticeDto } from "../models/notices.dto";
import { connectedNoticeSender } from "./notice-delivery.service";
import { noticeFields, noticeMessages, renderNotice } from "../utils/notices";
import { rsvpCalendar } from "../config/reminders.config";
import { whatsappInvitationUrl, whatsappRecipient } from "./whatsapp-invitations.service";

@Injectable()
export class EventNoticesService {
  constructor(
    private db: Db,
    private reminders: EventRsvpService,
  ) {}

  private async ownedEvent(user: { role: string; sub: string }, eventId: string) {
    if (user.role !== "COORDENADOR") throw new ForbiddenException();
    const event = await eventNoticesRepository.findFirstEventForOwnedEvent(this.db, eventId, user);
    if (!event) throw new ForbiddenException("Acesso negado ao evento.");
    return event;
  }

  async getMessages(actor: SessionUser, eventId: string) {
    const event = await this.ownedEvent(actor, eventId);
    return {
      ...noticeMessages(event.noticeMessages),
      registration: event.coordinator.registrationInvite ?? defaultRegistrationInvite,
    };
  }

  async saveMessages(actor: SessionUser, eventId: string, dto: NoticeMessagesDto) {
    const event = await this.ownedEvent(actor, eventId);
    const registration = dto.registration?.trim();
    const messages = {
      invitation: dto.invitation?.trim() ?? noticeMessages(event.noticeMessages).invitation,
      payment: dto.payment.trim(),
      training: dto.training.trim(),
      rsvp: dto.rsvp.trim(),
    };
    if (registration === "" || Object.values(messages).some((message) => !message))
      throw new BadRequestException("Preencha o texto de todos os modelos.");
    await eventNoticesRepository.updateEventForSaveMessages(this.db, eventId, messages, registration);
    return { ...messages, registration: registration ?? event.coordinator.registrationInvite ?? defaultRegistrationInvite };
  }

  async updateReminder(actor: SessionUser, eventId: string, dto: EventReminderSettingsDto) {
    await this.ownedEvent(actor, eventId);
    return eventNoticesRepository.updateEventForUpdateReminder(this.db, eventId, dto);
  }

  async send(actor: SessionUser, eventId: string, dto: EventNoticeDto) {
    const event = await this.ownedEvent(actor, eventId);
    const ids = [...new Set(dto.participantIds ?? [])];
    if (!dto.all && !ids.length)
      throw new BadRequestException("Selecione pelo menos um membro da equipe.");
    if (dto.all && ids.length)
      throw new BadRequestException("Informe todos ou uma seleção de destinatários.");

    const trainingUrl = URL.parse(event.trainingLink?.trim() ?? "");
    if (
      dto.type === "training" &&
      (!event.onlineTraining ||
        !trainingUrl ||
        !["http:", "https:"].includes(trainingUrl.protocol) ||
        trainingUrl.username ||
        trainingUrl.password)
    )
      throw new BadRequestException(
        "Ative o treinamento online e informe um link válido nos dados do evento.",
      );

    const day = event.date?.toISOString().slice(0, 10);
    let publicUrl: URL | null = null;
    if (dto.type === "rsvp") {
      if (!day || day < rsvpCalendar.format(new Date()) || event.operationStatus !== "NAO_INICIADO")
        throw new BadRequestException("O evento precisa ter data válida e ainda não ter começado.");
      const master = await eventNoticesRepository.findFirstUserForSend(this.db);
      publicUrl = whatsappInvitationUrl(master?.whatsappInvitationUrl);
      if (!publicUrl)
        throw new BadRequestException("Configure o endereço HTTPS público no painel master.");
    }

    const members = await eventNoticesRepository.listParticipationForSend(
      this.db,
      eventId,
      dto,
      ids,
    );
    if (!dto.all && members.length !== ids.length)
      throw new BadRequestException("Um ou mais destinatários não fazem parte da equipe.");
    if (!members.length) throw new BadRequestException("Este evento ainda não tem equipe.");

    const sendText = await connectedNoticeSender(
      actor.sub, event.coordinator.whatsappSenderPhone, this.db,
      dto.type === "training" ? "Treinamento" : "Confirmação de presença",
    );
    const messages = noticeMessages(event.noticeMessages);
    const results: { userId: string; name: string; sent: boolean; reason?: string }[] = [];
    for (let offset = 0; offset < members.length; offset += 8) {
      results.push(
        ...(await Promise.all(
          members.slice(offset, offset + 8).map(async (member) => {
            const result = { userId: member.userId, name: member.user.name, sent: false };
            const phone = whatsappRecipient(member.user.phone);
            if (!member.user.active || !phone)
              return { ...result, reason: "Conta inativa ou WhatsApp inválido." };
            if (dto.type === "rsvp" && member.rsvpDeclinedFor?.toISOString().slice(0, 10) === day)
              return { ...result, reason: "Ausência já informada." };
            if (dto.type === "rsvp" && member.rsvpConfirmedFor?.toISOString().slice(0, 10) === day)
              return { ...result, reason: "Presença já confirmada." };
            try {
              const assistant = event.assistants.find(entry => entry.userId === member.userId);
              const text = renderNotice(messages[dto.type], {
                ...noticeFields(event, member.assignments, assistant ? assistant.function : member.invitedFunction),
                nome: member.user.name,
                evento: event.name,
                coordenador: event.coordinator.name,
              });
              const message =
                dto.type === "training"
                  ? `${text}\n\nLink do treinamento: ${trainingUrl!.href}`
                  : await this.reminders.reminderMessage(publicUrl!, member.id, day!, text);
              await sendText(phone, message);
            } catch {
              return { ...result, reason: "O WhatsApp não confirmou o envio." };
            }
            if (dto.type === "rsvp") {
              await eventNoticesRepository.updateManyParticipationForSend(
                this.db,
                member,
                event,
                day,
              );
            }
            return { ...result, sent: true };
          }),
        )),
      );
    }
    await eventNoticesRepository.recordNoticeResult(
      this.db, eventId, dto.type, results.filter(result => result.sent).length, results.length, dto.all,
    );
    return { results };
  }
}
