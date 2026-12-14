import { FeedbackService } from "../../../core/services/feedback.service";
import { CommonModule } from "@angular/common";
import { HttpErrorResponse } from "@angular/common/http";
import { Component, inject, input, OnInit, signal } from "@angular/core";
import { MatProgressSpinnerModule } from "@angular/material/progress-spinner";
import { ThemePreferenceComponent } from "../../../shared/components/theme-preference.component";

import type { EventInvitation } from "../models/invitations.model";
import { InvitationsService } from "../services/invitations.service";

@Component({
  selector: "app-event-invitation",
  standalone: true,
  imports: [CommonModule, MatProgressSpinnerModule, ThemePreferenceComponent],
  templateUrl: "./event-invitation.component.html",
  styleUrl: "./event-invitation.component.scss",
})
export class EventInvitationComponent implements OnInit {
  readonly code = input.required<string>();
  readonly rsvp = input(false);
  readonly declined = signal(false);
  private readonly feedback = inject(FeedbackService);
  private readonly api = inject(InvitationsService);
  readonly invitation = signal<EventInvitation | null>(null);
  readonly loading = signal(true);
  readonly confirming = signal(false);
  readonly error = signal("");

  ngOnInit(): void {
    this.feedback.loads.track(() => this.api.preview(this.code(), this.rsvp())).subscribe({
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
    this.api.confirm(this.code(), this.rsvp(), confirmed).subscribe({
      next: (response) => {
        const registrationUrl = !this.rsvp() && confirmed ? response?.registrationUrl : undefined;
        this.invitation.set({ ...invitation, confirmed, registrationUrl });
        this.declined.set(!confirmed);
        if (registrationUrl) window.location.assign(registrationUrl);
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
    if (error.status === 409) return "A oferta mudou. Solicite um novo convite à coordenação.";
    return [400, 404].includes(error.status)
      ? "Convite inválido ou expirado."
      : "Não foi possível consultar ou confirmar o convite. Tente novamente.";
  }
}
