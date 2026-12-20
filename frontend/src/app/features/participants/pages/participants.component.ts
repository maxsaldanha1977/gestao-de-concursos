import { PhoneNumberComponent } from "../../../shared/components/phone-number.component";
import { DialCodeComponent } from "../../../shared/components/dial-code.component";
import { createRosterForm, pixLabels } from "../models/roster-form";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { MatSelectModule } from "@angular/material/select";
import { ErrorStateMatcher } from "@angular/material/core";
import { finalize } from "rxjs";
import { formatValue, rawValue } from "../../../shared/input-mask";
import { InputMaskDirective } from "../../../shared/input-mask.directive";
import Swal from "sweetalert2";
import { ParticipantsService } from "../services/participants.service";
import { Component, inject } from "@angular/core";
import { WorkspaceViewModel } from "../../../core/layout/workspace.viewmodel";
import { CommonModule } from "@angular/common";
import { FormsModule, ReactiveFormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatCardModule } from "@angular/material/card";
import { MatIconModule } from "@angular/material/icon";
import { MatTooltipModule } from "@angular/material/tooltip";
import { MatProgressSpinnerModule } from "@angular/material/progress-spinner";
import { MatExpansionModule } from "@angular/material/expansion";
import { WhatsappIconComponent } from "../../../shared/components/whatsapp-icon.component";

@Component({
  selector: "app-participants",
  standalone: true,
  imports: [PhoneNumberComponent, DialCodeComponent,
    InputMaskDirective,
    CommonModule,
    FormsModule, ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    MatTooltipModule,
    MatExpansionModule,
    MatProgressSpinnerModule,
    WhatsappIconComponent,
  ],
  styleUrl: "./participants.component.scss",
  templateUrl: "./participants.component.html",
})
export class ParticipantsComponent {
  readonly app = inject(WorkspaceViewModel);
  private readonly participantsApi = inject(ParticipantsService);

  get pendingRegistrationRequestCount() {
    return this.app.registrationRequests.filter(
      (request) => request.status === "PENDING",
    ).length;
  }

  async approveParticipantRegistration(request: any) {
    const confirmation = await Swal.fire({
      icon: "question",
      title: `Aprovar o cadastro de ${request.name}?`,
      text: "A aprovação vincula o participante à sua equipe. O participante usará a senha definida no cadastro.",
      showCancelButton: true,
      confirmButtonText: "Aprovar cadastro",
      cancelButtonText: "Cancelar",
    });
    if (!confirmation.isConfirmed) return;
    this.participantsApi.approveParticipantRegistration(request.id, {})
      .subscribe({
        next: (result) => {
          this.app.loadParticipantRoster();
          this.app.successAlert(
            "Cadastro aprovado",
            result.createdAccount
              ? result.needsRecovery
                ? "Oriente o participante a usar Esqueci minha senha para o primeiro acesso pelo WhatsApp."
                : "O participante já pode entrar com a senha definida no cadastro."
              : "A conta existente foi vinculada sem alterar os dados pessoais ou a senha.",
          );
        },
        error: (e) =>
          this.app.showError(e, "Não foi possível aprovar a solicitação."),
      });
  }

  async rejectParticipantRegistration(request: any) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: `Rejeitar o cadastro de ${request.name}?`,
      text: "Nenhuma conta será criada e sua lista de participantes não será alterada.",
      showCancelButton: true,
      confirmButtonText: "Rejeitar",
      cancelButtonText: "Cancelar",
    });
    if (!confirmation.isConfirmed) return;
    this.participantsApi.rejectParticipantRegistration(request.id, {})
      .subscribe({
        next: () => {
          this.app.registrationRequests = this.app.registrationRequests.filter(
            (entry) => entry.id !== request.id,
          );
          this.app.successAlert(
            "Solicitação rejeitada",
            "Nenhuma conta foi criada para este cadastro.",
          );
        },
        error: (e) =>
          this.app.showError(e, "Não foi possível rejeitar a solicitação."),
      });
  }

  retryRegistrationNotification(request: any) {
    this.participantsApi.retryRegistrationNotification(request.id, {})
      .subscribe({
        next: (result) => {
          if (result.sent) {
            request.coordinatorNotificationError = null;
            this.app.successAlert("Aviso enviado", "A notificação foi reenviada.");
          } else {
            this.app.showError(null, result.message || "Não foi possível reenviar o aviso.");
          }
        },
        error: (e) =>
          this.app.showError(e, "Não foi possível reenviar o aviso."),
      });
  }

  get externalParticipants() {
    const own = new Set(this.app.participantRoster.map((participant) => participant.id));
    return this.app.participantDirectory.filter((participant) => !own.has(participant.id));
  }

  get filteredExternalParticipants() {
    const query = this.app.participantRosterSearch.trim().toLocaleLowerCase("pt-BR");
    return this.externalParticipants.filter((participant) => participant.name.toLocaleLowerCase("pt-BR").includes(query));
  }

  get filteredParticipantRoster() {
    const query = this.app.participantRosterSearch.trim().toLocaleLowerCase("pt-BR");
    if (!query) return this.app.participantRoster;
    return this.app.participantRoster.filter((participant) =>
      [
        participant.name,
        participant.email,
        participant.cpf,
        participant.phone,
        participant.pixKey,
      ].some((value) =>
        String(value || "")
          .toLocaleLowerCase("pt-BR")
          .includes(query),
      ),
    );
  }

  readonly rosterForm = createRosterForm();
  readonly immediate: ErrorStateMatcher = { isErrorState: control => !!control?.invalid };
  readonly pixLabels = pixLabels;
  readonly formatValue = formatValue;
  editingId: string | null = null;
  saving = false;

  editRosterParticipant(participant: any) {
    if (this.saving) return;
    this.app.rosterPanelExpanded[participant.id] = true;
    this.editingId = participant.id;
    this.rosterForm.reset({
      name: participant.name || "", cpf: participant.cpf || "", email: participant.email || "",
      phone: rawValue(participant.phone || "", "PHONE"),
      pixKeyType: participant.pixKeyType || "", pixKey: participant.pixKey || "",
    });
  }

  cancelEditRosterParticipant() {
    this.editingId = null;
    this.rosterForm.reset();
  }

  saveRosterParticipant(participant: any) {
    if (!this.rosterForm.valid || this.saving || this.editingId !== participant.id) return;
    const data = this.rosterForm.getRawValue();
    this.saving = true;
    this.participantsApi.saveRosterParticipant(participant.id, {
      ...data, name: data.name.trim(), email: data.email.trim(),
      pixKey: rawValue(data.pixKey.trim(), data.pixKeyType),
    })
      .pipe(finalize(() => this.saving = false))
      .subscribe({
        next: (updated) => {
          this.app.participantRoster = this.app.participantRoster
            .map((entry) =>
              entry.id === updated.id
                ? { ...entry, ...updated }
                : entry,
            )
            .sort((first, second) =>
              String(first.name).localeCompare(String(second.name), "pt-BR"),
            );
          this.cancelEditRosterParticipant();
          this.app.successAlert(
            "Cadastro atualizado",
            `Os dados de ${updated.name} foram atualizados.`,
          );
        },
        error: (e) =>
          this.app.showError(e, "Não foi possível editar o cadastro do participante."),
      });
  }

  async removeRosterParticipant(participant: any) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Remover da lista de participantes?",
      text: `${participant.name} deixará de aparecer nas novas alocações. A conta e o histórico nos eventos não serão apagados.`,
      showCancelButton: true,
      confirmButtonText: "Remover da lista",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!confirmation.isConfirmed) return;
    this.participantsApi.removeRosterParticipant(participant.id)
      .subscribe({
        next: () => {
          this.app.participantRoster = this.app.participantRoster.filter(
            (entry) => entry.id !== participant.id,
          );
          this.app.successAlert(
            "Participante removido",
            `${participant.name} foi removido da sua lista.`,
          );
        },
        error: (e) =>
          this.app.showError(e, "Não foi possível remover o participante da lista."),
      });
  }
}
