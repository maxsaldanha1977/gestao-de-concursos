import { registrationInvite } from "../../../shared/registration-invite";
import { CommonModule } from "@angular/common";
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatListModule } from "@angular/material/list";
import { finalize } from "rxjs";
import Swal from "sweetalert2";

import type { ManualNoticeType, NoticeType, NoticeMessages, TeamMember, NoticeResult } from "../models/operations.model";
import { NoticesService } from "../services/notices.service";

@Component({
  selector: "app-event-notices",
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatListModule],
  templateUrl: "./event-notices.component.html",
  styleUrl: "./event-notices.component.scss",
})
export class EventNoticesComponent implements OnChanges {
  @Input({ required: true }) eventId!: string;
  @Input() members: TeamMember[] = [];
  @Input() eventName = "";
  @Input() coordinatorName = "";
  @Input() onlineTraining = false;
  @Input() trainingLink?: string;
  @Input() savedLeadDays?: number;
  @Output() leadDaysSaved = new EventEmitter<number>();
  @Output() registrationSaved = new EventEmitter<string>();
  @Output() noticeProcessed = new EventEmitter<void>();

  private readonly api = inject(NoticesService);
  readonly messagePlaceholders = "Use {{nome}}, {{evento}}, {{coordenador}}, {{funcao}}, {{valorFuncao}} e {{chegadaEquipe}} para inserir o nome da pessoa, o evento, o coordenador, a função, o valor da função e o horário de chegada da equipe.";
  readonly registrationPlaceholders = "Use {{coordenador}} para o nome e {{formulario}} para o link. Sem esse marcador, o link será acrescentado ao final.";
  type: NoticeType = "payment";
  sendType: ManualNoticeType | "" = "";
  sendAll = false;
  selectedIds = new Set<string>();
  leadDays: number | null = 2;
  results: NoticeResult[] = [];
  error = "";
  settingsError = "";
  settingsMessage = "";
  saving = false;
  sending = false;
  messages: NoticeMessages | null = null;
  savedMessages: NoticeMessages | null = null;
  loadingMessages = false;
  savingMessages = false;
  messagesError = "";
  messagesStatus = "";

  ngOnChanges(changes: SimpleChanges) {
    if (changes["eventId"]) {
      this.sendType = "";
      this.sendAll = false;
      this.selectedIds.clear();
      this.clearFeedback();
      this.settingsMessage = "";
      this.settingsError = "";
      this.loadMessages();
    }
    if (changes["eventId"] || changes["savedLeadDays"]) this.leadDays = this.savedLeadDays ?? 2;
  }

  private loadMessages() {
    const eventId = this.eventId;
    this.messages = null;
    this.savedMessages = null;
    this.messagesStatus = "";
    this.messagesError = "";
    this.loadingMessages = true;
    this.api.messages(this.eventId).subscribe({
      next: (messages) => {
        if (this.eventId !== eventId) return;
        this.savedMessages = messages;
        this.messages = { ...messages };
        this.loadingMessages = false;
      },
      error: () => {
        if (this.eventId !== eventId) return;
        this.loadingMessages = false;
        void Swal.fire({ icon: "error", title: "Não foi possível carregar os modelos de avisos.", confirmButtonText: "Entendi" });
      },
    });
  }

  get messagesDirty() {
    return !!this.messages && (Object.keys(this.messages) as NoticeType[]).some(
      (type) => this.messages?.[type] !== this.savedMessages?.[type],
    );
  }

  preview(messages: NoticeMessages, type: NoticeType, sending = false) {
    const ids = sending ? this.recipientIds : [];
    const member = ids.length === 1 ? this.members.find(item => item.userId === ids[0]) : undefined;
    const job = member?.assignments?.[0]?.function ?? member?.invitedFunction;
    const fallback = member ? "A definir" : undefined;
    const values = {
      nome: member?.user?.name || "Nome do participante",
      funcao: job?.name || fallback || "[função]",
      valorFuncao: job?.payAmount == null ? fallback || "[valor da função]"
        : Number(job.payAmount).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }),
      chegadaEquipe: "[horário de chegada da equipe]",
      evento: this.eventName,
      coordenador: this.coordinatorName || "Nome do coordenador",
    };
    if (type === "registration") return registrationInvite(messages.registration, values.coordenador, "[link do formulário]");
    const body = messages[type].replace(
      /{{(nome|evento|coordenador|funcao|valorFuncao|chegadaEquipe)}}/g, (_, field: keyof typeof values) => values[field],
    ) ?? "";
    if (type === "invitation") return `${body}\n\n[link individual do convite]`;
    if (type === "training") return `${body}\n\nLink do treinamento: ${this.trainingLink || "[link do evento]"}`;
    if (type === "rsvp") return `${body}\n\nData da prova: [data do evento]\nResponder: [link de confirmação]`;
    return body;
  }

  saveMessages() {
    if (!this.messages || !this.messagesDirty || this.savingMessages) return;
    const eventId = this.eventId;
    const draft = this.messages;
    this.messagesError = "";
    this.messagesStatus = "";
    if (Object.values(draft).some((message) => !message.trim())) {
      this.messagesError = "Preencha o texto de todos os modelos.";
      return;
    }
    this.savingMessages = true;
    const submitted = { ...draft };
    const registration = submitted.registration !== this.savedMessages?.registration ? submitted.registration : undefined;
    this.api.saveMessages(this.eventId, { ...submitted, registration })
      .pipe(finalize(() => (this.savingMessages = false)))
      .subscribe({
        next: (messages) => {
          if (this.eventId !== eventId) return;
          this.savedMessages = messages;
          for (const type of Object.keys(messages) as NoticeType[]) {
            if (draft[type] === submitted[type]) draft[type] = messages[type];
          }
          this.registrationSaved.emit(messages.registration);
          this.messagesStatus = "Modelos salvos.";
        },
        error: (error) => {
          if (this.eventId === eventId) this.messagesError = error.error?.message || "Não foi possível salvar os modelos de avisos.";
        },
      });
  }

  get sortedMembers() {
    return [...this.members].sort((first, second) =>
      (first.user?.name ?? "").localeCompare(second.user?.name ?? "", "pt-BR", { sensitivity: "base" }),
    );
  }

  get sentCount() {
    return this.results.filter((result) => result.sent).length;
  }

  get recipientIds() {
    return this.members.filter(member => this.sendAll || this.selectedIds.has(member.userId))
      .map(member => member.userId);
  }

  toggleAll(checked: boolean) {
    this.sendAll = checked;
    this.selectedIds.clear();
    this.clearFeedback();
  }

  get canSend() {
    return !!this.sendType && !!this.messages && !this.savingMessages &&
      this.messages[this.sendType] === this.savedMessages?.[this.sendType] &&
      !this.sending && this.members.length > 0 &&
      this.recipientIds.length > 0 &&
      (this.sendType !== "training" || !!(this.onlineTraining && this.trainingLink));
  }

  toggleRecipient(id: string, checked: boolean) {
    this.clearFeedback();
    if (this.sendAll) {
      this.selectedIds = new Set(this.recipientIds);
      this.sendAll = false;
    }
    if (checked) this.selectedIds.add(id);
    else this.selectedIds.delete(id);
  }

  clearFeedback() {
    this.results = [];
    this.error = "";
  }

  saveSettings() {
    if (this.saving) return;
    this.settingsMessage = "";
    this.settingsError = "";
    const leadDays = this.leadDays ?? 2;
    if (!Number.isInteger(leadDays) || leadDays < 1 || leadDays > 2147483647) {
      this.settingsError = "Informe um número inteiro e positivo de dias.";
      return;
    }
    const eventId = this.eventId;
    this.saving = true;
    this.api.reminder(this.eventId, leadDays)
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: (settings) => {
          if (this.eventId !== eventId) return;
          this.leadDays = settings.rsvpLeadDays;
          this.settingsMessage = "Antecedência salva.";
          this.leadDaysSaved.emit(settings.rsvpLeadDays);
        },
        error: (error) => {
          if (this.eventId === eventId) this.settingsError = error.error?.message || "Não foi possível salvar a antecedência.";
        },
      });
  }

  async sendNotice() {
    const type = this.sendType;
    if (!type || !this.canSend) return;
    const eventId = this.eventId;
    const all = this.sendAll;
    const participantIds = this.recipientIds;
    if (all || participantIds.length > 1) {
      const confirmation = await Swal.fire({
        icon: "question",
        title: all ? "Enviar aviso para toda a equipe?" : `Enviar aviso para ${participantIds.length} pessoas?`,
        text: type === "training" ? "Aviso de treinamento online" : "Solicitação de confirmação de presença",
        showCancelButton: true, confirmButtonText: "Enviar", cancelButtonText: "Cancelar",
      });
      if (!confirmation.isConfirmed || this.eventId !== eventId || type !== this.sendType || all !== this.sendAll || !this.canSend) return;
    }
    this.clearFeedback();
    this.sending = true;
    this.api.send(this.eventId, { type, all, participantIds: all ? [] : participantIds })
      .pipe(finalize(() => (this.sending = false)))
      .subscribe({
        next: ({ results }) => {
          if (this.eventId !== eventId) return;
          this.results = results;
          this.noticeProcessed.emit();
        },
        error: (error) => {
          if (this.eventId === eventId) this.error = error.error?.message || "Não foi possível enviar os avisos.";
        },
      });
  }
}
