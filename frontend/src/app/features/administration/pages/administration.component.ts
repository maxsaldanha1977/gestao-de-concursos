import { PhoneNumberComponent } from "../../../shared/components/phone-number.component";
import { CoordinatorApprovalsComponent } from "../components/coordinator-approvals.component";
import { InputMaskDirective } from "../../../shared/input-mask.directive";
import { firstValueFrom } from "rxjs";
import Swal from "sweetalert2";
import { AdministrationService } from "../services/administration.service";
import { Component, inject, signal } from "@angular/core";
import { WorkspaceViewModel } from "../../../core/layout/workspace.viewmodel";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatCardModule } from "@angular/material/card";
import { MatIconModule } from "@angular/material/icon";
import { MatTooltipModule } from "@angular/material/tooltip";
import { MatProgressSpinnerModule } from "@angular/material/progress-spinner";
import { WhatsAppSettingsComponent } from "../../whatsapp/components/whatsapp-settings.component";
import { MatExpansionModule } from "@angular/material/expansion";
import { WhatsappIconComponent } from "../../../shared/components/whatsapp-icon.component";

@Component({
  selector: "app-administration",
  standalone: true,
  imports: [PhoneNumberComponent,
    InputMaskDirective,
    CoordinatorApprovalsComponent,
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    MatTooltipModule,
    MatExpansionModule,
    MatProgressSpinnerModule,
    WhatsAppSettingsComponent,
    WhatsappIconComponent,
  ],
  styleUrl: "./administration.component.scss",
  templateUrl: "./administration.component.html",
})
export class AdministrationComponent {
  readonly app = inject(WorkspaceViewModel);
  private readonly administrationApi = inject(AdministrationService);

  get sortedMasterCoordinators() {
    return [...this.app.masterCoordinators].sort((first, second) =>
      first.name.localeCompare(second.name, "pt-BR", { sensitivity: "base" }),
    );
  }

  async editCoordinator(coordinator: any) {
    const values = await this.app.formPopup("Editar coordenador", [
      { name: "name", label: "Nome completo", required: true, value: coordinator.name },
      { name: "email", label: "E-mail de acesso", type: "email", required: true, value: coordinator.email },
      { name: "phone", label: "WhatsApp", type: "tel", maxlength: 30, placeholder: "(21) 99999-9999", value: coordinator.phone ?? "" },
    ], async ({ name, email, phone }) => {
      const updated = await firstValueFrom(this.administrationApi.editCoordinator(coordinator.id, { name, email, ...(phone ? { phone } : {}) }));
      this.app.masterCoordinators = this.app.masterCoordinators.map((entry) =>
        entry.id === updated.id ? { ...entry, ...updated } : entry,
      );
    });
    if (values) this.app.successAlert("Coordenador atualizado", "Os dados do coordenador foram salvos.");
  }

  saveCoordinatorFee(coordinator: any) {
    this.administrationApi.editCoordinator(coordinator.id, { monthlyFee: this.app.masterFees[coordinator.id] }).subscribe({ next: () => this.app.loadMasterCoordinators(), error: (e) => this.app.showError(e, "Não foi possível salvar a mensalidade.") });
  }

  toggleCoordinator(coordinator: any) {
    this.administrationApi.editCoordinator(coordinator.id, { active: !coordinator.active }).subscribe({ next: () => this.app.loadMasterCoordinators(), error: (e) => this.app.showError(e, "Não foi possível alterar o acesso.") });
  }

  toggleCoordinatorVip(coordinator: any) {
    const vipAccess = !coordinator.vipAccess;
    this.administrationApi.editCoordinator(coordinator.id, { vipAccess }).subscribe({
      next: () => this.app.loadMasterCoordinators(),
      error: (e) => this.app.showError(e, "Não foi possível alterar o plano VIP."),
    });
  }

  createCoordinatorInvoice(coordinator: any) {
    const now = new Date();
    const periodStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
    this.administrationApi.createCoordinatorInvoice(coordinator.id, { periodStart, amount: this.app.masterFees[coordinator.id] ?? coordinator.monthlyFee }).subscribe({ next: () => this.app.loadMasterCoordinators(), error: (e) => this.app.showError(e, "Não foi possível gerar a cobrança.") });
  }

  setInvoicePaid(coordinator: any, invoice: any, paid: boolean) {
    this.administrationApi.setInvoicePaid(coordinator.id, invoice.id, { paid }).subscribe({ next: () => this.app.loadMasterCoordinators(), error: (e) => this.app.showError(e, "Não foi possível atualizar o pagamento.") });
  }

  readonly checkingDeletion = signal(false);

  async deleteCoordinator(id: string) {
    if (this.checkingDeletion()) return;
    this.checkingDeletion.set(true);
    try {
      const rows = await firstValueFrom(this.administrationApi.loadMasterCoordinators());
      const coordinator = rows.find(row => row.id === id);
      if (!coordinator) {
        this.app.loadMasterCoordinators();
        this.app.showError(null, "Este coordenador não consta mais na lista.");
        return;
      }
      if (!coordinator.deletionRequestedAt) {
        await Swal.fire({
          icon: "info",
          title: "Aguardando solicitação de exclusão",
          text: `${coordinator.name} precisa acessar Meu perfil e selecionar “Solicitar exclusão dos dados da conta”. Para apenas bloquear o acesso, use “Inativar acesso” na lista de coordenadores.`,
          confirmButtonText: "Entendi",
        });
        return;
      }
      const result = await Swal.fire({
        icon: "warning",
        title: "Excluir coordenador?",
        text: `A conta de ${coordinator.name}, seus eventos e registros serão apagados permanentemente.`,
        input: "text",
        inputLabel: `Digite ${coordinator.email} para confirmar`,
        showCancelButton: true,
        confirmButtonText: "Excluir coordenador",
        cancelButtonText: "Cancelar",
        customClass: { confirmButton: "confirm-danger" },
        inputValidator: value => value.trim().toLowerCase() === coordinator.email.toLowerCase()
          ? undefined : "O e-mail informado não confere.",
      });
      if (!result.isConfirmed) return;
      await firstValueFrom(this.administrationApi.deleteCoordinator(id));
      this.app.successAlert("Dados excluídos", "A conta e os dados vinculados foram removidos.");
      this.app.loadMasterCoordinators();
    } catch (error) {
      this.app.showError(error, "Não foi possível processar a exclusão do coordenador.");
    } finally {
      this.checkingDeletion.set(false);
    }
  }
}
