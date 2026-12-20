import { PhoneNumberComponent } from "../../../shared/components/phone-number.component";
import { Component, inject } from "@angular/core";
import { CommonModule } from "@angular/common";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { MatListModule } from "@angular/material/list";
import { MatProgressSpinnerModule } from "@angular/material/progress-spinner";
import { MatTooltipModule } from "@angular/material/tooltip";
import { firstValueFrom } from "rxjs";
import Swal from "sweetalert2";
import { WorkspaceViewModel } from "../../../core/layout/workspace.viewmodel";
import { WhatsappIconComponent } from "../../../shared/components/whatsapp-icon.component";
import type { BoardAccount } from "../models/board-report.model";
import { BoardReportService } from "../services/board-report.service";

@Component({
  selector: "app-board-members",
  standalone: true,
  imports: [PhoneNumberComponent, CommonModule, MatButtonModule, MatIconModule, MatListModule, MatProgressSpinnerModule, MatTooltipModule, WhatsappIconComponent],
  templateUrl: "./board-members.component.html",
  styleUrl: "./board-members.component.scss",
})
export class BoardMembersComponent {
  readonly app = inject(WorkspaceViewModel);
  private readonly api = inject(BoardReportService);

  get sortedBoardAccounts() {
    return [...this.app.boardAccounts].sort((first, second) =>
      first.name.localeCompare(second.name, "pt-BR", { sensitivity: "base" }),
    );
  }

  async editBoardMember(account: BoardAccount) {
    const values = await this.app.formPopup("Editar responsável da banca", [
      { name: "name", label: "Nome completo", maxlength: 120, required: true, value: account.name },
      { name: "email", label: "E-mail de acesso", type: "email", maxlength: 254, required: true, value: account.email },
      { name: "phone", label: "WhatsApp com DDD", type: "tel", maxlength: 30, placeholder: "(21) 99999-9999", required: true, value: account.phone ?? "" },
    ], async ({ name, email, phone }) => {
      const updated = await firstValueFrom(this.api.updateBoardMember(account.id, { name, email, phone }));
      this.app.boardAccounts = this.app.boardAccounts.map(entry => entry.id === updated.id ? { ...entry, ...updated } : entry);
    });
    if (values) {
      this.app.load();
      this.app.successAlert("Responsável atualizado", "Os dados foram salvos.");
    }
  }

  async deleteBoardMember(account: BoardAccount) {
    const result = await Swal.fire({
      icon: "warning",
      title: "Excluir responsável da banca?",
      text: `A conta de ${account.name} será excluída permanentemente e perderá acesso a todos os eventos vinculados. Os eventos serão mantidos.`,
      showCancelButton: true,
      focusCancel: true,
      confirmButtonText: "Excluir conta",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!result.isConfirmed) return;
    this.api.deleteBoardMember(account.id).subscribe({
      next: () => {
        this.app.boardAccounts = this.app.boardAccounts.filter(entry => entry.id !== account.id);
        this.app.load();
        this.app.successAlert("Responsável excluído", "A conta foi removida.");
      },
      error: (error) => this.app.showError(error, "Não foi possível excluir a conta."),
    });
  }
}
