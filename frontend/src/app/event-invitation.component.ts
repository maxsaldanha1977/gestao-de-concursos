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
        <h1 id="invitation-title">Convite para concurso</h1>
        @if (loading()) {
          <p class="loading-status" role="status">
            <mat-spinner diameter="20" aria-hidden="true" />
            Carregando convite…
          </p>
        } @else if (invitation(); as details) {
          <h2>{{ details.event.name }}</h2>
          @if (details.event.date) {
            <p>{{ details.event.date | date: "dd/MM/yyyy" : "+0000" }}</p>
          }
          @if (details.confirmed) {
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
  private readonly http = inject(HttpClient);
  readonly invitation = signal<EventInvitation | null>(null);
  readonly loading = signal(true);
  readonly confirming = signal(false);
  readonly error = signal("");

  ngOnInit(): void {
    this.http.post<EventInvitation>(`${this.api()}/event-invitations/preview`, { code: this.code() }).subscribe({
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

  confirm(): void {
    const invitation = this.invitation();
    if (!invitation || invitation.confirmed || this.confirming()) return;
    this.confirming.set(true);
    this.error.set("");
    this.http.post(`${this.api()}/event-invitations/confirm`, { code: this.code() }).subscribe({
      next: () => {
        this.invitation.set({ ...invitation, confirmed: true });
        this.confirming.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.errorMessage(error));
        this.confirming.set(false);
      },
    });
  }

  private errorMessage(error: HttpErrorResponse): string {
    return [400, 404].includes(error.status)
      ? "Convite inválido ou expirado."
      : "Não foi possível consultar ou confirmar o convite. Tente novamente.";
  }
}
