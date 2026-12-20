import { MatIconModule } from "@angular/material/icon";
import { InvitationLinksComponent } from "./invitation-links.component";
import { Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from "@angular/material/dialog";
import { firstValueFrom } from "rxjs";
import { InvitationData, invitationPreview, offerValue } from "../models/team-invitation";
import { OperationsService } from "../services/operations.service";

@Component({
  selector: "app-team-invitation",
  standalone: true,
  imports: [MatIconModule, InvitationLinksComponent, FormsModule, MatDialogModule],
  templateUrl: "./team-invitation.component.html",
  styleUrl: "./team-invitation.component.scss",
})
export class TeamInvitationComponent {
  readonly data = inject<InvitationData>(MAT_DIALOG_DATA);
  readonly dialog = inject(MatDialogRef<TeamInvitationComponent>);
  private readonly api = inject(OperationsService);
  readonly offerValue = offerValue;
  readonly selected = new Set<string>();
  readonly sending = signal(false);
  readonly results = signal<{ name: string; error?: string }[]>([]);
  jobId = "";
  query = "";
  previewId = "";

  get job() {
    return this.data.jobs.find(job => job.id === this.jobId);
  }

  get filtered() {
    const query = this.query.trim().toLocaleLowerCase("pt-BR");
    return this.data.people.filter(person => person.name.toLocaleLowerCase("pt-BR").includes(query));
  }

  get recipients() {
    return this.data.people.filter(person => this.selected.has(person.id));
  }

  toggle(id: string, checked: boolean) {
    if (checked) this.selected.add(id);
    else this.selected.delete(id);
    if (!this.selected.has(this.previewId)) this.previewId = this.recipients[0]?.id ?? "";
  }

  get preview() {
    const person = this.recipients.find(person => person.id === this.previewId);
    return this.job && person ? invitationPreview(this.data, this.job, person.name) : "";
  }

  async send() {
    const job = this.job;
    const recipients = this.recipients;
    if (!job || !recipients.length || this.sending() || this.results().length) return;
    this.sending.set(true);
    this.dialog.disableClose = true;
    try {
      for (const person of recipients) {
        let error: string | undefined;
        try {
          await firstValueFrom(this.api.inviteParticipant(this.data.eventId, {
            participantId: person.id, functionId: job.id,
          }));
        } catch (failure: unknown) {
          const message = (failure as { error?: { message?: string } })?.error?.message;
          error = message || "O envio não foi confirmado.";
        }
        this.results.update(items => [...items, { name: person.name, error }]);
      }
    } finally {
      this.sending.set(false);
      this.dialog.disableClose = false;
    }
  }
}
