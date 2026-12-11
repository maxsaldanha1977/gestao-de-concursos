import { CommonModule } from "@angular/common";
import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { Component, inject, input, OnInit, signal } from "@angular/core";
import { MatProgressSpinnerModule } from "@angular/material/progress-spinner";
import { ThemePreferenceComponent } from "./theme-preference.component";

interface EventInvitation {
  event: { name: string; date: string | null };
  confirmed: boolean;
}

@Component({
  selector: "app-event-invitation",
  standalone: true,
  imports: [CommonModule, MatProgressSpinnerModule, ThemePreferenceComponent],
  template: `
    <main class="shell">
      <header>
        <div class="brand">
          <img class="brand-logo" src="/assets/logo-gestao-concursos.svg" alt="" />
          <strong>Gestão de Concursos</strong>
        </div>
        <app-theme-preference />
      </header>
      <section class="detail invitation-content" aria-labelledby="invitation-title">
        <h1 id="invitation-title">{{ rsvp() ? "Confirme sua presença" : "Convite para concurso" }}</h1>
        @if (loading()) {
          <p class="loading-status" role="status">
            <mat-spinner diameter="20" aria-hidden="true" />
            Carregando…
          </p>
        } @else if (invitation(); as details) {
          <h2>{{ details.event.name }}</h2>
          @if (details.event.date) {
            <p>{{ details.event.date | date: "dd/MM/yyyy" : "+0000" }}</p>
          }
          @if (rsvp()) {
            @if (declined()) {
              <p role="status">Você informou que não comparecerá. Seu vínculo com este evento foi removido.</p>
            } @else if (details.confirmed) {
              <p role="status">Presença confirmada.</p>
            } @else {
              <p>Você comparecerá ao evento? Se optar por não comparecer, seu vínculo com o evento será removido.</p>
              <div class="response-actions">
                <button type="button" class="primary" [disabled]="confirming()" (click)="confirm()">Confirmo</button>
                <button type="button" class="secondary-action" [disabled]="confirming()" (click)="confirm(false)">Não comparecerei</button>
              </div>
            }
          } @else if (details.confirmed) {
            <p role="status">Convite confirmado. O coordenador deste evento já pode acessar os dados do seu cadastro para organizar a sua participação.</p>
          } @else {
            <p>Ao confirmar, você disponibiliza ao coordenador deste evento o nome, CPF, e-mail, telefone e chave Pix que constam no seu cadastro.</p>
            <button type="button" class="primary" [disabled]="confirming()" (click)="confirm()">
              {{ confirming() ? "Confirmando…" : "Confirmar participação" }}
            </button>
          }
        }
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
      </section>
    </main>
  `,
  styles: [`
    .response-actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .invitation-content {
      width: min(560px, calc(100% - 32px));
      margin: 32px auto;
      overflow-wrap: anywhere;
    }
  `],
})
export class EventInvitationComponent implements OnInit {
  readonly code = input.required<string>();
  readonly api = input.required<string>();
  readonly rsvp = input(false);
  readonly declined = signal(false);
  private readonly http = inject(HttpClient);
  readonly invitation = signal<EventInvitation | null>(null);
  readonly loading = signal(true);
  readonly confirming = signal(false);
  readonly error = signal("");

  ngOnInit(): void {
    const endpoint = this.rsvp() ? "event-rsvps" : "event-invitations";
    this.http.post<EventInvitation>(`${this.api()}/${endpoint}/preview`, { code: this.code() }).subscribe({
      next: (invitation) => {
        this.invitation.set(invitation);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.errorMessage(error));
        this.loading.set(false);
      },
    });
  }

  confirm(confirmed = true): void {
    const invitation = this.invitation();
    if (!invitation || invitation.confirmed || this.declined() || this.confirming()) return;
    this.confirming.set(true);
    this.error.set("");
    const path = this.rsvp() ? "event-rsvps/respond" : "event-invitations/confirm";
    const body = this.rsvp() ? { code: this.code(), confirmed } : { code: this.code() };
    this.http.post(`${this.api()}/${path}`, body).subscribe({
      next: () => {
        this.invitation.set({ ...invitation, confirmed });
        this.declined.set(!confirmed);
        this.confirming.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.errorMessage(error));
        this.confirming.set(false);
      },
    });
  }

  private errorMessage(error: HttpErrorResponse): string {
    if (this.rsvp()) {
      if (error.status === 409) return "A solicitação já foi respondida ou não está mais disponível.";
      return [400, 404].includes(error.status)
        ? "Solicitação de presença inválida ou expirada."
        : "Não foi possível registrar a resposta. Tente novamente.";
    }
    return [400, 404].includes(error.status)
      ? "Convite inválido ou expirado."
      : "Não foi possível consultar ou confirmar o convite. Tente novamente.";
  }
}
