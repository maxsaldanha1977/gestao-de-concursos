import { rawValue } from "../../../shared/input-mask";
import { InputMaskDirective } from "../../../shared/input-mask.directive";
import Swal from "sweetalert2";
import { ParticipantsService } from "../services/participants.service";
import { Component, inject } from "@angular/core";
import { WorkspaceViewModel } from "../../../core/layout/workspace.viewmodel";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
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
  imports: [
    InputMaskDirective,
    CommonModule,
    FormsModule,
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
      text: "A aprovação adicionará a pessoa à sua lista de participantes. O acesso ao sistema é reservado para coordenadores, assistentes da coordenação e master.",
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
              ? "A pessoa foi adicionada à sua lista de participantes. O acesso ao sistema só será liberado se for designada assistente da coordenação."
              : "A conta existente foi adicionada à sua lista de participantes. O acesso ao sistema permanece restrito a assistentes designados.",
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

  editRosterParticipant(participant: any) {
    this.app.rosterPanelExpanded[participant.id] = true;
    this.app.editingRosterParticipantId = participant.id;
    this.app.editingRosterParticipantName = participant.name || "";
    this.app.editingRosterParticipantCpf = participant.cpf || "";
    this.app.editingRosterParticipantEmail = participant.email || "";
    this.app.editingRosterParticipantPhone = participant.phone || "";
    this.app.editingRosterParticipantPixKey = participant.pixKey || "";
    this.app.editingRosterParticipantPixKeyType = participant.pixKeyType || "";
  }

  cancelEditRosterParticipant() {
    this.app.editingRosterParticipantId = null;
    this.app.editingRosterParticipantName = "";
    this.app.editingRosterParticipantCpf = "";
    this.app.editingRosterParticipantEmail = "";
    this.app.editingRosterParticipantPhone = "";
    this.app.editingRosterParticipantPixKey = "";
    this.app.editingRosterParticipantPixKeyType = "";
  }

  saveRosterParticipant(participant: any) {
    this.participantsApi.saveRosterParticipant(participant.id, {
          name: this.app.editingRosterParticipantName.trim(),
          email: this.app.editingRosterParticipantEmail.trim(),
          cpf: this.app.cpfDigits(this.app.editingRosterParticipantCpf),
          phone: rawValue(this.app.editingRosterParticipantPhone || "", "PHONE"),
          pixKey: rawValue(this.app.editingRosterParticipantPixKey.trim(), this.app.editingRosterParticipantPixKeyType),
          pixKeyType: this.app.editingRosterParticipantPixKeyType,
        })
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
