import Swal from "sweetalert2";
import { FunctionsService } from "../services/functions.service";
import { Component, inject } from "@angular/core";
import { WorkspaceViewModel } from "../../../core/layout/workspace.viewmodel";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { MatTooltipModule } from "@angular/material/tooltip";
import { MatListModule } from "@angular/material/list";
import { MatProgressSpinnerModule } from "@angular/material/progress-spinner";

@Component({
  selector: "app-functions",
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatListModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
  ],
  styleUrl: "./functions.component.scss",
  templateUrl: "./functions.component.html",
})
export class FunctionsComponent {
  readonly app = inject(WorkspaceViewModel);
  private readonly functionsApi = inject(FunctionsService);

  get sortedCoordinatorFunctions() {
    return [...this.app.coordinatorFunctions].sort((first: any, second: any) =>
      String(first?.name || "").localeCompare(
        String(second?.name || ""),
        "pt-BR",
        { sensitivity: "base" },
      ),
    );
  }

  createCoordinatorFunction() {
    const name = this.app.newCoordinatorFunctionName.trim();
    if (!name) return;
    this.functionsApi.createCoordinatorFunction({ name, spaceType: this.app.newCoordinatorFunctionSpaceType })
      .subscribe({
        next: (fn) => {
          this.app.coordinatorFunctions = [...this.app.coordinatorFunctions, fn];
          this.app.newCoordinatorFunctionName = "";
          this.app.newCoordinatorFunctionSpaceType = "SALA";
          this.app.successAlert("Função adicionada", `${fn.name} está no catálogo geral.`);
        },
        error: (e) =>
          this.app.showError(e, "Não foi possível adicionar a função ao catálogo."),
      });
  }

  async editCoordinatorFunction(fn: any) {
    const values = await this.app.formPopup(`Editar função ${fn.name}`, [
      {
        name: "name",
        label: "Nome da função",
        type: "text",
        value: fn.name,
        required: true,
      },
      {
        name: "spaceType",
        label: "Tipo de ambiente ou escopo",
        type: "select",
        value: fn.spaceType || "SALA",
        required: true,
        options: [
          { value: "SALA", label: "Sala" },
          { value: "BANHEIRO", label: "Banheiro" },
          { value: "CORREDOR", label: "Corredor" },
          { value: "SALA_COORDENACAO", label: "Sala de coordenação" },
          { value: "ANDAR", label: "Andar (escopo de atuação)" },
        ],
      },
    ]);
    if (!values) return;
    this.saveCoordinatorFunction(fn, values.name, values.spaceType);
  }

  saveCoordinatorFunction(fn: any, name: string, spaceType: string) {
    const normalizedName = name.trim();
    if (!normalizedName) return;
    this.functionsApi.saveCoordinatorFunction(fn.id, {
          name: normalizedName,
          spaceType,
        })
      .subscribe({
        next: (updated) => {
          this.app.coordinatorFunctions = this.app.coordinatorFunctions.map(
            (entry) => (entry.id === updated.id ? updated : entry),
          );
          this.app.successAlert(
            "Função atualizada",
            `${updated.name} foi atualizada no catálogo geral.`,
          );
        },
        error: (e) =>
          this.app.showError(e, "Não foi possível atualizar a função."),
      });
  }

  async toggleCoordinatorFunction(fn: any) {
    const confirmation = await Swal.fire({
      icon: fn.active ? "warning" : "question",
      title: fn.active
        ? "Desativar função em todos os eventos?"
        : "Reativar função em todos os eventos?",
      text: fn.active
        ? `${fn.name} será desativada no catálogo permanente e em todos os eventos existentes. As alocações já registradas serão preservadas.`
        : `${fn.name} será reativada no catálogo permanente e em todos os eventos associados.`,
      showCancelButton: true,
      confirmButtonText: fn.active ? "Desativar" : "Reativar",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: fn.active ? "confirm-danger" : "" },
    });
    if (!confirmation.isConfirmed) return;
    const request = fn.active
      ? this.functionsApi.deleteCoordinatorFunction(fn.id)
      : this.functionsApi.saveCoordinatorFunction(fn.id, { active: true });
    request.subscribe({
      next: (updated) => {
        this.app.coordinatorFunctions = this.app.coordinatorFunctions.map((entry) =>
          entry.id === fn.id ? { ...entry, active: updated.active } : entry,
        );
        this.app.successAlert(
          fn.active ? "Função desativada" : "Função reativada",
          `${fn.name} foi atualizada no catálogo permanente e nos eventos.`,
        );
      },
      error: (e) =>
        this.app.showError(e, "Não foi possível atualizar o status da função."),
    });
  }
}
