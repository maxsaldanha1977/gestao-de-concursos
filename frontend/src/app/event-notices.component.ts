import { CommonModule } from "@angular/common";
import { HttpClient, HttpHeaders } from "@angular/common/http";
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatListModule } from "@angular/material/list";
import { finalize } from "rxjs";
import Swal from "sweetalert2";

type NoticeType = "payment" | "training" | "rsvp";
type NoticeMessages = Record<NoticeType, string>;
type Audience = "one" | "selected" | "all";
interface TeamMember {
  userId: string;
  user?: { name?: string };
}
interface NoticeResult {
  userId: string;
  name: string;
  sent: boolean;
  reason?: string;
}

@Component({
  selector: "app-event-notices",
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatListModule],
  template: `
    <section class="notice-settings" aria-label="Lembrete automático de presença">
      <h3>Lembrete de Confirmação de Presença</h3>
      <p>O sistema solicita a confirmação pelo WhatsApp antes da primeira data de prova.</p>
      <form class="notice-settings-form" (ngSubmit)="saveSettings()">
        <label>
          Antecedência (dias corridos)
          <input name="leadDays" type="number" min="1" max="2147483647" step="1"
            [(ngModel)]="leadDays" placeholder="2" />
        </label>
        <button mat-button type="submit" class="secondary-action" [disabled]="saving">Salvar antecedência</button>
      </form>
      <p *ngIf="settingsMessage" role="status">{{ settingsMessage }}</p>
      <p *ngIf="settingsError" class="error" role="alert">{{ settingsError }}</p>
    </section>

    <section class="notice-composer" aria-label="Mensagens dos avisos">
      <h3>Mensagens dos avisos</h3>
      <p *ngIf="loadingMessages" role="status">Carregando mensagens…</p>
      <p *ngIf="messagesError" class="error" role="alert">{{ messagesError }}</p>
      @if (messages; as drafts) {
        <form (ngSubmit)="saveMessages()">
          <label>
            Tipo de aviso
            <select name="noticeType" [(ngModel)]="type" (ngModelChange)="clearFeedback()">
              <option value="payment">Pagamento efetuado</option>
              <option value="training">Treinamento online</option>
              <option value="rsvp">Confirmar presença</option>
            </select>
          </label>
          <label>
            Mensagem
            <textarea name="noticeMessage" rows="4" maxlength="2000" required
              [(ngModel)]="drafts[type]" (ngModelChange)="messagesStatus = ''"></textarea>
          </label>
          <p class="muted">{{ messagePlaceholders }}</p>
          <div class="notice-preview">
            <strong>Prévia</strong>
            <p>{{ messagePreview }}</p>
          </div>
          <div class="notice-actions">
            <button type="submit" class="secondary-action" [disabled]="savingMessages || !messagesDirty">Salvar mensagens</button>
          </div>
        </form>
      }
      <p *ngIf="messagesStatus" role="status">{{ messagesStatus }}</p>
    </section>

    @if (type === "payment") {
      <p class="muted">O aviso de pagamento é enviado automaticamente pelo WhatsApp quando o pagamento é confirmado.</p>
    } @else if (messages) {
      <section class="notice-composer" aria-label="Envio de avisos">
        <h3>Enviar aviso por WhatsApp</h3>
        <form (ngSubmit)="sendNotice()">
          <label>
            Destinatários
            <select name="audience" [(ngModel)]="audience" (ngModelChange)="clearFeedback()">
              <option value="one">Individual</option>
              <option value="selected">Selecionados</option>
              <option value="all">Toda a equipe</option>
            </select>
          </label>
          @if (type === "training" && (!onlineTraining || !trainingLink)) {
            <p class="muted">Ative o treinamento online e salve o link na edição do evento.</p>
          }
          <p class="muted" *ngIf="messages[type] !== savedMessages?.[type]">Salve a mensagem antes de enviar.</p>
          @if (audience === "one") {
            <label>
              Membro da equipe
              <select name="recipient" [(ngModel)]="recipient">
                <option value="">Selecione</option>
                @for (member of sortedMembers; track member.userId) {
                  <option [value]="member.userId">{{ member.user?.name || "Membro da equipe" }}</option>
                }
              </select>
            </label>
          } @else if (audience === "selected") {
            <fieldset>
              <legend>Membros da equipe</legend>
              <mat-list>
                @for (member of sortedMembers; track member.userId) {
                  <mat-list-item>
                    <label class="notice-recipient">
                      <input type="checkbox" [checked]="selectedIds.has(member.userId)"
                        (change)="toggleRecipient(member.userId, $any($event.target).checked)" />
                      {{ member.user?.name || "Membro da equipe" }}
                    </label>
                  </mat-list-item>
                }
              </mat-list>
            </fieldset>
          } @else {
            <p class="muted">{{ members.length }} {{ members.length === 1 ? "membro da equipe" : "membros da equipe" }}</p>
          }

          <div class="notice-actions">
            <button type="submit" class="primary" [disabled]="!canSend"> {{ sending ? "Enviando…" : "Enviar aviso" }}</button>
          </div>
        </form>

        <p *ngIf="!members.length" class="muted">Este evento ainda não tem equipe.</p>
        <p *ngIf="error" class="error" role="alert">{{ error }}</p>
        @if (results.length) {
          <p role="status">{{ sentCount }} de {{ results.length }} avisos enviados.</p>
          <ul *ngIf="sentCount < results.length">
            @for (result of results; track result.userId) {
              <li *ngIf="!result.sent">{{ result.name }} · {{ result.reason }}</li>
            }
          </ul>
        }
      </section>
    }
  `,
  styles: [`
    :host { display: grid; gap: 18px; }
    .notice-settings, .notice-composer, .notice-composer form { display: grid; gap: 10px; }
    h3, p, label { margin: 0; }
    .notice-settings-form { display: flex; flex-wrap: wrap; align-items: end; gap: 10px; }
    fieldset { min-width: 0; border: 1px solid var(--color-divider); border-radius: 8px; }
    fieldset mat-list { max-height: 280px; overflow: auto; }
    .notice-recipient { display: flex; align-items: center; gap: 10px; }
    .notice-actions { display: flex; justify-content: flex-end; }
    .notice-preview { display: grid; gap: 6px; padding: 10px; border-radius: 8px; background: var(--color-surface-subtle); }
    .notice-preview p { white-space: pre-wrap; overflow-wrap: anywhere; }
  `],
})
export class EventNoticesComponent implements OnChanges {
  @Input({ required: true }) api!: string;
  @Input({ required: true }) token!: string;
  @Input({ required: true }) eventId!: string;
  @Input() members: TeamMember[] = [];
  @Input() eventName = "";
  @Input() coordinatorName = "";
  @Input() onlineTraining = false;
  @Input() trainingLink?: string;
  @Input() savedLeadDays?: number;
  @Output() leadDaysSaved = new EventEmitter<number>();
  @Output() rsvpSent = new EventEmitter<void>();

  private readonly http = inject(HttpClient);
  readonly messagePlaceholders = "Use {{nome}}, {{evento}} e {{coordenador}} para inserir o nome da pessoa, do evento e do coordenador responsável.";
  type: NoticeType = "payment";
  audience: Audience = "one";
  recipient = "";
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
      this.recipient = "";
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
    this.http.get<NoticeMessages>(`${this.endpoint}/messages`, { headers: this.headers }).subscribe({
      next: (messages) => {
        if (this.eventId !== eventId) return;
        this.savedMessages = messages;
        this.messages = { ...messages };
        this.loadingMessages = false;
      },
      error: () => {
        if (this.eventId !== eventId) return;
        this.loadingMessages = false;
        this.messagesError = "Não foi possível carregar as mensagens.";
      },
    });
  }

  get messagesDirty() {
    return !!this.messages && (Object.keys(this.messages) as NoticeType[]).some(
      (type) => this.messages?.[type] !== this.savedMessages?.[type],
    );
  }

  get messagePreview() {
    const values = {
      nome: "Nome do participante",
      evento: this.eventName,
      coordenador: this.coordinatorName || "Nome do coordenador",
    };
    const body = this.messages?.[this.type]?.replace(
      /{{(nome|evento|coordenador)}}/g, (_, field: keyof typeof values) => values[field],
    ) ?? "";
    if (this.type === "training") return `${body}\n\nLink do treinamento: ${this.trainingLink || "[link do evento]"}`;
    if (this.type === "rsvp") return `${body}\n\nData da prova: [data do evento]\nResponder: [link de confirmação]`;
    return body;
  }

  saveMessages() {
    if (!this.messages || !this.messagesDirty || this.savingMessages) return;
    const eventId = this.eventId;
    const draft = this.messages;
    this.messagesError = "";
    this.messagesStatus = "";
    if (Object.values(draft).some((message) => !message.trim())) {
      this.messagesError = "Preencha o texto dos três avisos.";
      return;
    }
    this.savingMessages = true;
    const submitted = { ...draft };
    this.http.put<NoticeMessages>(`${this.endpoint}/messages`, submitted, { headers: this.headers })
      .pipe(finalize(() => (this.savingMessages = false)))
      .subscribe({
        next: (messages) => {
          if (this.eventId !== eventId) return;
          this.savedMessages = messages;
          for (const type of Object.keys(messages) as NoticeType[]) {
            if (draft[type] === submitted[type]) draft[type] = messages[type];
          }
          this.messagesStatus = "Mensagens salvas.";
        },
        error: (error) => {
          if (this.eventId === eventId) this.messagesError = error.error?.message || "Não foi possível salvar as mensagens.";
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

  private get recipientIds() {
    if (this.audience === "all") return [];
    return this.members.filter((member) => this.audience === "one"
      ? member.userId === this.recipient : this.selectedIds.has(member.userId)).map((member) => member.userId);
  }

  get canSend() {
    return this.type !== "payment" && !!this.messages &&
      this.messages[this.type] === this.savedMessages?.[this.type] &&
      !this.sending && this.members.length > 0 &&
      (this.audience === "all" || this.recipientIds.length > 0) &&
      (this.type !== "training" || !!(this.onlineTraining && this.trainingLink));
  }

  private get endpoint() {
    return `${this.api}/events/${this.eventId}/notices`;
  }

  private get headers() {
    return new HttpHeaders({ Authorization: `Bearer ${this.token}` });
  }

  toggleRecipient(id: string, checked: boolean) {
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
    this.http.put<{ rsvpLeadDays: number }>(`${this.endpoint}/reminder`, { rsvpLeadDays: leadDays }, { headers: this.headers })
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
    if (!this.canSend) return;
    const eventId = this.eventId;
    const all = this.audience === "all";
    const type = this.type;
    const participantIds = this.recipientIds;
    if (all) {
      const confirmation = await Swal.fire({
        icon: "question", title: "Enviar aviso para toda a equipe?",
        text: "O sistema enviará o aviso aos membros aptos a recebê-lo.",
        showCancelButton: true, confirmButtonText: "Enviar", cancelButtonText: "Cancelar",
      });
      if (!confirmation.isConfirmed || this.eventId !== eventId || this.sending) return;
    }
    this.clearFeedback();
    this.sending = true;
    this.http.post<{ results: NoticeResult[] }>(this.endpoint, { type, all, participantIds }, { headers: this.headers })
      .pipe(finalize(() => (this.sending = false)))
      .subscribe({
        next: ({ results }) => {
          if (this.eventId !== eventId) return;
          this.results = results;
          if (type === "rsvp" && this.sentCount) this.rsvpSent.emit();
        },
        error: (error) => {
          if (this.eventId === eventId) this.error = error.error?.message || "Não foi possível enviar os avisos.";
        },
      });
  }
}
