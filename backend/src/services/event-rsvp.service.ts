import { AttendanceChangesService } from "./attendance-changes.service";
import { releaseAllocation, eventAssistantIds } from "../repositories/team.repository";
import * as eventRsvpRepository from "../repositories/event-rsvp.repository";
import { Db } from "../repositories/database.repository";
import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Prisma } from "@prisma/client";
import { RsvpToken } from "../models/notices.model";
import { noticeFields, noticeMessages, renderNotice } from "../utils/notices";
import { rsvpCalendar, rsvpRetryMs, rsvpPurpose } from "../config/reminders.config";
import {
  whatsappInvitationUrl,
  whatsappRecipient,
  coordinatorInstanceName,
  evolutionInstance,
  evolutionOwnerNumber,
  prepareWhatsAppTextSender,
} from "./whatsapp-invitations.service";

@Injectable()
export class EventRsvpService implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly logger = new Logger(EventRsvpService.name);

  constructor(
    private db: Db,
    private jwt: JwtService,
    private readonly attendanceChanges: AttendanceChangesService = new AttendanceChangesService(),
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.sendDueReminders(), 60_000);
    this.timer.unref();
    void this.sendDueReminders();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async sendDueReminders() {
    if (this.running) return;
    this.running = true;
    try {
      const now = new Date();
      const today = rsvpCalendar.format(now);
      const windows = await eventRsvpRepository.findReminderWindows(this.db, today);
      if (!windows.length) return;

      const retry = [
        { rsvpAttemptedAt: null },
        { rsvpAttemptedAt: { lte: new Date(now.getTime() - rsvpRetryMs) } },
      ];
      const candidates = await eventRsvpRepository.listParticipationForSendDueReminders(
        this.db,
        retry,
        windows,
      );
      if (!candidates.length) return;
      const master = await eventRsvpRepository.findFirstUserForSendDueReminders(this.db);
      const publicUrl = whatsappInvitationUrl(master?.whatsappInvitationUrl);
      if (!publicUrl) return;

      const connected = new Map<string, Promise<boolean>>();
      for (let offset = 0; offset < candidates.length; offset += 8) {
        await Promise.all(
          candidates.slice(offset, offset + 8).map(async ({ id, event, user, userId, assignments, invitedFunction }) => {
            const recipient = whatsappRecipient(user.phone);
            if (!event.date) return;
            const day = event.date.toISOString().slice(0, 10);
            const eventDate = new Date(`${day}T00:00:00.000Z`);
            const instanceName = coordinatorInstanceName(event.coordinatorId);
            try {
              const claim = await eventRsvpRepository.updateManyParticipationForSendDueReminders(
                this.db,
                id,
                event,
                user,
                eventDate,
                retry,
                now,
              );
              if (!claim.count || !recipient) return;
              if (!connected.has(instanceName)) {
                connected.set(
                  instanceName,
                  evolutionInstance(instanceName).then(
                    (instance) =>
                      instance?.connectionStatus === "open" &&
                      evolutionOwnerNumber(instance.ownerJid) ===
                        event.coordinator.whatsappSenderPhone,
                  ),
                );
              }
              if (!(await connected.get(instanceName))) return;
              const assistant = event.assistants.find(entry => entry.userId === userId);
              await prepareWhatsAppTextSender({ db: this.db, coordinatorId: event.coordinatorId, category: "Confirmação de presença" }, instanceName)(
                recipient,
                await this.reminderMessage(
                  publicUrl,
                  id,
                  day,
                  renderNotice(noticeMessages(event.noticeMessages).rsvp, {
                    ...noticeFields(event, assignments, assistant ? assistant.function : invitedFunction),
                    nome: user.name,
                    evento: event.name,
                    coordenador: event.coordinator.name,
                  }),
                ),
              );
              await eventRsvpRepository.finalizeReminderAttempt(this.db, id, now, event, eventDate);
            } catch {
              this.logger.warn(
                "Falha ao enviar um lembrete de presença. O envio será tentado novamente na janela programada.",
              );
            }
          }),
        );
      }
    } catch {
      this.logger.error("Não foi possível processar a fila de confirmações de presença.");
    } finally {
      this.running = false;
    }
  }

  async reminderMessage(publicUrl: URL, participationId: string, day: string, message: string) {
    const expiresAt = new Date(`${day}T00:00:00-03:00`);
    expiresAt.setUTCDate(expiresAt.getUTCDate() + 1);
    const code = await this.jwt.signAsync(
      { purpose: rsvpPurpose, participationId, date: day } satisfies RsvpToken,
      { expiresIn: Math.floor((expiresAt.getTime() - Date.now()) / 1000) },
    );
    const link = new URL(publicUrl);
    link.hash = new URLSearchParams({ presenca: code }).toString();
    return `${message}\n\nData da prova: ${day.split("-").reverse().join("/")}\nResponder: ${link.href}`;
  }

  private async readCode(code: string) {
    let payload: RsvpToken;
    try {
      payload = await this.jwt.verifyAsync<RsvpToken>(code);
    } catch {
      throw new NotFoundException("Solicitação inválida ou expirada.");
    }
    if (payload.purpose !== rsvpPurpose)
      throw new NotFoundException("Solicitação inválida ou expirada.");
    const day = new Date(`${payload.date}T00:00:00.000Z`);
    const end = new Date(day);
    end.setUTCDate(end.getUTCDate() + 1);
    return {
      day,
      where: {
        id: payload.participationId,
        event: { date: { gte: day, lt: end }, operationStatus: "NAO_INICIADO" },
        user: { active: true, role: "PARTICIPANTE" },
      } satisfies Prisma.ParticipationWhereInput,
    };
  }

  async preview(code: string) {
    const { day, where } = await this.readCode(code);
    const participation = await eventRsvpRepository.findFirstParticipationForPreview(
      this.db,
      where,
    );
    if (!participation) throw new NotFoundException("Solicitação inválida ou expirada.");
    return {
      event: participation.event,
      declined: participation.rsvpDeclinedFor?.getTime() === day.getTime(),
      confirmed: participation.rsvpConfirmedFor?.getTime() === day.getTime(),
    };
  }

  async respond(code: string, confirmed: boolean) {
    const { day, where } = await this.readCode(code);
    const response = await this.db.$transaction(async (tx) => {
      const participation = await eventRsvpRepository.findFirstParticipationForRespond(tx, where);
      if (!participation) throw new NotFoundException("Solicitação inválida ou expirada.");
      const result = await eventRsvpRepository.updateManyParticipationForRespond(
        tx, where, day, confirmed, participation.userId,
      );
      if (!result.count) {
        if (confirmed && (await eventRsvpRepository.findConfirmedParticipation(tx, where, day)))
          return;
        throw new ConflictException("A solicitação já foi respondida ou não está mais disponível.");
      }
      await eventRsvpRepository.recordDecision(tx, participation, confirmed, day);
      if (!confirmed) await releaseAllocation(tx, participation);
      return { participation, assistants: await eventAssistantIds(tx, participation.eventId) };
    });
    if (response) this.attendanceChanges.publish(
      response.participation.event.coordinatorId, response.participation.userId, response.assistants,
    );
    return { confirmed };
  }
}
