import type { StepAction } from "../models/coordination";
import { CoordinationComponent } from "../components/coordination.component";
import { finalize } from "rxjs";
import Swal from "sweetalert2";
import { OperationsService } from "../services/operations.service";
import { AfterViewInit, Component, inject, ViewChild } from "@angular/core";
import { WorkspaceViewModel } from "../../../core/layout/workspace.viewmodel";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatCardModule } from "@angular/material/card";
import { MatIconModule } from "@angular/material/icon";
import { MatTooltipModule } from "@angular/material/tooltip";
import { MatSlideToggleModule } from "@angular/material/slide-toggle";
import { EventNoticesComponent } from "../components/event-notices.component";
import { MatExpansionModule } from "@angular/material/expansion";
import { TeamComponent } from "../components/team.component";
import { StructureComponent } from "../components/structure.component";

@Component({
  selector: "app-operations",
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    MatTooltipModule,
    MatExpansionModule,
    MatSlideToggleModule,
    CoordinationComponent,
    EventNoticesComponent,
    TeamComponent,
    StructureComponent,
  ],
  styleUrl: "./operations.component.scss",
  templateUrl: "./operations.component.html",
})
export class OperationsComponent implements AfterViewInit {
  readonly app = inject(WorkspaceViewModel);
  private readonly operationsApi = inject(OperationsService);

  @ViewChild(StructureComponent) private structure?: StructureComponent;

  async runStepAction(action: StepAction) {
    const event = this.app.selected;
    if (!event || !this.app.canManageSelectedEvent || action === "none") return;
    if (action === "notices" && event.coordinatorId !== this.app.user?.id) return;
    if (action === "counts") {
      const structure = this.structure;
      if (!structure) return;
      const floors = (event.venues || []).flatMap((venue: any) =>
        this.app.sortedBuildings(venue).flatMap(building =>
          this.app.sortedFloors(building).filter(floor => structure.floorRoomSpaces(floor).length)
            .map(floor => ({ floor, label: [venue.name, building.name, floor.name].join(" · ") })),
        ),
      );
      if (!floors.length) {
        this.app.navigateToCrud("structure");
        this.app.showError(null, "Cadastre uma sala de aplicação no Mapa do local para registrar quantitativos.");
        return;
      }
      let floor = floors[0].floor;
      if (floors.length > 1) {
        const result = await Swal.fire({
          title: "Registrar Quantitativo", input: "select",
          inputOptions: Object.fromEntries(floors.map((entry: any) => [entry.floor.id, entry.label])),
          inputPlaceholder: "Selecione o andar", showCancelButton: true,
          confirmButtonText: "Abrir salas", cancelButtonText: "Cancelar",
          inputValidator: value => value ? undefined : "Selecione um andar.",
        });
        if (!result.isConfirmed || this.app.selected?.id !== event.id) return;
        floor = floors.find((entry: any) => entry.floor.id === result.value)?.floor;
      }
      if (floor) await structure.registerFloorRoomStudentCounts(floor);
      return;
    }
    if (action === "receipt" || action === "dispatch") {
      if (action === "receipt" && event.operationStatus === "EM_ANDAMENTO") {
        await this.openMailbagReceiptPopup();
        return;
      }
      this.app.navigateToCrud("mailbags");
      if (action === "dispatch" && event.operationStatus === "EM_ANDAMENTO") {
        setTimeout(() => {
          if (this.app.selected?.id !== event.id) return;
          document.querySelector("#crud-mailbags .mailbag-dispatch-form")
            ?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 350);
      }
      return;
    }
    this.app.navigateToCrud(action);
  }

  ngAfterViewInit() {
    const section = this.app.pendingCrudSection;
    if (section && this.app.selected) this.app.scrollToCrud(section);
  }

  formatBrazilianDateTime(value: string | Date): string {
    const date = value instanceof Date ? value : new Date(value);
    const time = date.toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    return `${date.toLocaleDateString("pt-BR")} às ${this.app.formatBrazilianTime(time)}`;
  }

  get scaleVenues() {
    return (this.app.selected?.venues || []).map((venue: any) => ({
      ...venue,
      buildings: this.app.sortedBuildings(venue).map((building: any) => ({
        ...building,
        floors: this.app.sortedFloors(building).map((floor: any) => ({
          ...floor,
          spaces: this.app.floorSpaces(floor).map((space: any) => ({
            ...space,
            participants: (this.app.selected?.participations || [])
              .filter((p: any) =>
                (p.assignments || []).some(
                  (a: any) =>
                    a.spaceId === space.id || a.space?.id === space.id,
                ),
              )
              .map((p: any) => p.user?.name || "Membro da equipe"),
          })),
        })),
      })),
    }));
  }

  scaleSpaceLabel(space: any) {
    const name = String(space?.name || "").trim();
    return name ? name.toLocaleUpperCase("pt-BR") : "AMBIENTE";
  }

  crudLabel(section: string | null) {
    return (
      (
        {
          structure: "a estrutura de locais e espaços",
          participants: "o cadastro da equipe",
          coordination: "o roteiro da coordenação",
          mailbags: "os malotes",
          checklist: "o checklist",
          notices: "os avisos",
        } as Record<string, string>
      )[section || ""] || "o cadastro"
    );
  }

  closeOperation() {
    this.app.pendingCrudSection = null;
    this.app.selected = null;
    this.app.dashboard = null;
    this.app.loadingDashboard = false;
    localStorage.removeItem("selectedEventId");
  }

  hasClosingCheck(bag: any) {
    return (bag.checks || []).some((c: any) => c.stage === "FECHAMENTO");
  }

  getMailbagCheck(bag: any, stage: string) {
    return (bag.checks || []).find((check: any) => check.stage === stage);
  }

  startEventOperation() {
    this.operationsApi.startEventOperation(this.app.selected.id, {})
      .subscribe({
        next: (r) => {
          Object.assign(this.app.selected, r);
          this.app.refreshSelectedEvent();
          this.app.successAlert("Evento iniciado", "A operação foi aberta.");
        },
        error: (e) => this.app.showError(e, "Não foi possível iniciar o evento."),
      });
  }

  readBagPhoto(event: any, target: any) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    if (file.size > 7 * 1024 * 1024) {
      this.app.showError(null, "A foto deve ter no máximo 7 MB.");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => (target.photoData = String(reader.result || ""));
    reader.onerror = () => this.app.showError(null, "Não foi possível ler a foto.");
    reader.readAsDataURL(file);
  }

  editMailbagCheck(check: any) {
    this.app.editingMailbagCheckId = check.id;
    this.app.mailbagCheckDraft = {
      correctionReason: "",
      sealId: check.sealId || "",
      sealStatus: check.sealStatus || "INTEGRO",
      observation: check.observation || "",
      occurrence: check.occurrence || "",
      photoData: check.photoData || "",
      visualConfirmed: !!check.visualConfirmed,
    };
  }

  cancelEditMailbagCheck() {
    this.app.editingMailbagCheckId = null;
    this.app.mailbagCheckDraft = {};
  }

  viewMailbagCheck(bag: any, check: any) {
    const stage =
      check.stage === "ABERTURA"
        ? "Recebimento das provas"
        : "Envio do malote ao correio";
    const values = [
      `<p><strong>Malote:</strong> ${this.app.escapePopupHtml(bag.labelId)}</p>`,
      `<p><strong>Lacre:</strong> ${this.app.escapePopupHtml(check.sealId)}</p>`,
      `<p><strong>Estado:</strong> ${this.app.escapePopupHtml(check.sealStatus)}</p>`,
      check.observation
        ? `<p><strong>Observação:</strong> ${this.app.escapePopupHtml(check.observation)}</p>`
        : "",
      check.occurrence
        ? `<p><strong>Ocorrência:</strong> ${this.app.escapePopupHtml(check.occurrence)}</p>`
        : "",
      `<p><strong>Conferência visual:</strong> ${check.visualConfirmed ? "Confirmada" : "Não confirmada"}</p>`,
      `<p><strong>Registrado em:</strong> ${this.app.escapePopupHtml(this.formatBrazilianDateTime(check.createdAt))}</p>`,
      `<p><strong>Responsável:</strong> ${this.app.escapePopupHtml(check.authorName || check.userId)}</p>`,
      check.correctionReason ? `<p><strong>Justificativa:</strong> ${this.app.escapePopupHtml(check.correctionReason)}</p>` : "",
      check.updatedAt
        ? `<p><strong>Atualizado em:</strong> ${this.app.escapePopupHtml(this.formatBrazilianDateTime(check.updatedAt))}</p>`
        : "",
    ].join("");
    Swal.fire({
      title: `${stage} do malote`,
      html: values,
      imageUrl: check.photoData || undefined,
      imageAlt: `Foto do processo: ${stage.toLowerCase()}`,
      imageWidth: 640,
      confirmButtonText: "Fechar",
    });
  }

  saveMailbagCheck(bag: any, check: any) {
    this.operationsApi.saveMailbagCheck(this.app.selected.id, bag.id, check.id, this.app.mailbagCheckDraft)
      .subscribe({
        next: () => {
          this.cancelEditMailbagCheck();
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Conferência atualizada",
            "A nova versão foi registrada e a anterior foi preservada.",
          );
        },
        error: (e) =>
          this.app.showError(e, "Não foi possível editar a conferência do malote."),
      });
  }

  async openMailbagReceiptPopup() {
    if (this.app.savingMailbag) return;
    const result = await Swal.fire({
      title: "Recebimento do malote de provas",
      html: `
        <div class="swal-mailbag-form">
          <label for="receipt-label">Etiqueta do malote</label>
          <input id="receipt-label" class="swal2-input" placeholder="Ex.: PROVAS-001">
          <label for="receipt-seal">Número do lacre</label>
          <input id="receipt-seal" class="swal2-input" placeholder="Número do lacre">
          <label for="receipt-status">Estado do lacre</label>
          <select id="receipt-status" class="swal2-select">
            <option value="INTEGRO">Íntegro</option>
            <option value="VIOLADO">Violado</option>
            <option value="AUSENTE">Ausente</option>
          </select>
          <label for="receipt-observation">Observações</label>
          <input id="receipt-observation" class="swal2-input" placeholder="Opcional">
          <label for="receipt-photo">Foto da etiqueta e do lacre</label>
          <input id="receipt-photo" class="swal2-file" type="file" accept="image/*">
          <label class="swal-mailbag-confirm" for="receipt-visual">
            <input id="receipt-visual" type="checkbox">
            Confirmei visualmente a etiqueta e o lacre
          </label>
        </div>`,
      customClass: { popup: "swal-form-popup" },
      showCancelButton: true,
      confirmButtonText: "Registrar recebimento",
      cancelButtonText: "Cancelar",
      focusConfirm: false,
      preConfirm: async () => {
        const popup = Swal.getPopup();
        const value = (selector: string) =>
          popup?.querySelector<HTMLInputElement | HTMLSelectElement>(selector)?.value.trim() || "";
        const labelId = value("#receipt-label");
        const sealId = value("#receipt-seal");
        const sealStatus = value("#receipt-status");
        const observation = value("#receipt-observation");
        const photo = popup?.querySelector<HTMLInputElement>("#receipt-photo")?.files?.[0];
        const visualConfirmed = !!popup?.querySelector<HTMLInputElement>("#receipt-visual")?.checked;
        if (!labelId || !sealId) {
          Swal.showValidationMessage("Informe a etiqueta do malote e o número do lacre.");
          return false;
        }
        if (!photo) {
          Swal.showValidationMessage("Anexe uma foto da etiqueta e do lacre.");
          return false;
        }
        if (!photo.type.startsWith("image/")) {
          Swal.showValidationMessage("Selecione um arquivo de imagem válido.");
          return false;
        }
        if (photo.size > 7 * 1024 * 1024) {
          Swal.showValidationMessage("A foto deve ter no máximo 7 MB.");
          return false;
        }
        if (!visualConfirmed) {
          Swal.showValidationMessage("Confirme visualmente a etiqueta e o lacre.");
          return false;
        }
        try {
          const photoData = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ""));
            reader.onerror = () => reject(new Error("Não foi possível ler a foto."));
            reader.readAsDataURL(photo);
          });
          return { labelId, sealId, sealStatus, observation, photoData, visualConfirmed };
        } catch {
          Swal.showValidationMessage("Não foi possível ler a foto selecionada. Tente novamente.");
          return false;
        }
      },
    });
    if (result.isConfirmed && result.value) this.registerOpeningBag(result.value);
  }

  registerOpeningBag(draft: any) {
    if (this.app.savingMailbag) return;
    this.app.savingMailbag = true;
    void Swal.fire({
      title: "Registrando recebimento",
      text: "Aguarde enquanto salvamos a conferência do malote.",
      allowOutsideClick: false,
      allowEscapeKey: false,
      didOpen: () => Swal.showLoading(),
    });
    this.operationsApi.registerOpeningBag(this.app.selected.id, draft)
      .subscribe({
        next: () => {
          this.app.savingMailbag = false;
          Swal.close();
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Malote registrado",
            "O recebimento das provas foi registrado.",
          );
        },
        error: (e) => {
          this.app.savingMailbag = false;
          Swal.close();
          this.app.showError(e, "Não foi possível registrar o recebimento do malote.");
        },
      });
  }

  saveClosingCheck(bag: any) {
    this.operationsApi.saveClosingCheck(this.app.selected.id, bag.id, bag.closeDraft)
      .subscribe({
        next: () => {
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Envio ao correio registrado",
            "A conferência do malote para envio foi salva.",
          );
        },
        error: (e) =>
          this.app.showError(e, "Não foi possível registrar o envio ao correio."),
      });
  }

  finishEventOperation() {
    this.operationsApi.finishEventOperation(this.app.selected.id, {})
      .subscribe({
        next: (r) => {
          Object.assign(this.app.selected, r);
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Evento encerrado",
            "Todos os malotes foram conferidos ou tiveram ocorrência registrada.",
          );
        },
        error: (e) => this.app.showError(e, "Não foi possível encerrar o evento."),
      });
  }

  async reopenEventOperation() {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Reabrir operação?",
      text: "O evento voltará para Não iniciado. Os malotes e as conferências serão preservados.",
      showCancelButton: true,
      confirmButtonText: "Reabrir operação",
      cancelButtonText: "Cancelar",
    });
    if (!confirmation.isConfirmed) return;
    this.operationsApi.reopenEventOperation(this.app.selected.id, {})
      .subscribe({
        next: (event) => {
          Object.assign(this.app.selected, event);
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Operação reaberta",
            "O status voltou para Não iniciado e o histórico foi preservado.",
          );
        },
        error: (e) => this.app.showError(e, "Não foi possível reabrir a operação."),
      });
  }

  printScale() {
    window.print();
  }

  toggleItem(item: any) {
    if (this.app.checklistSaving.has(item.id)) return;
    this.app.checklistSaving.add(item.id);
    this.operationsApi.toggleItem(this.app.selected.id, item.id, {})
      .pipe(finalize(() => this.app.checklistSaving.delete(item.id)))
      .subscribe({
        next: (updated) => {
          item.checked = updated.checked;
          this.app.refreshSelectedEvent();
        },
        error: (e) => this.app.showError(e, "Não foi possível atualizar a conferência do item."),
      });
  }

  editChecklistItem(item: any) {
    this.app.editingChecklistId = item.id;
    this.app.editingChecklistDescription = item.description;
    this.app.editingChecklistQuantity = item.quantity;
  }

  cancelChecklistEdit() {
    this.app.editingChecklistId = null;
    this.app.editingChecklistDescription = "";
    this.app.editingChecklistQuantity = 1;
  }

  saveChecklistItem(item: any) {
    this.operationsApi.saveChecklistItem(this.app.selected.id, item.id, {
          description: this.app.editingChecklistDescription.trim(),
          quantity: Number(this.app.editingChecklistQuantity),
        })
      .subscribe({
        next: (r) => {
          Object.assign(item, r);
          this.cancelChecklistEdit();
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Material atualizado",
            "O item do checklist foi salvo.",
          );
        },
        error: (e) => this.app.showError(e, "Não foi possível atualizar o item."),
      });
  }

  async deleteChecklistItem(item: any) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Excluir material?",
      text: `“${item.description}” será removido do checklist.`,
      showCancelButton: true,
      confirmButtonText: "Excluir item",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!confirmation.isConfirmed) return;
    this.operationsApi.deleteChecklistItem(this.app.selected.id, item.id)
      .subscribe({
        next: () => {
          this.app.selected.checklist = this.app.selected.checklist.filter(
            (i: any) => i.id !== item.id,
          );
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Material excluído",
            "O item foi removido do checklist.",
          );
        },
        error: (e) => this.app.showError(e, "Não foi possível excluir o item."),
      });
  }

  async addItem() {
    const values = await this.app.formPopup("Adicionar material ao checklist", [
      { name: "description", label: "Descrição do material", required: true },
      {
        name: "quantity",
        label: "Quantidade",
        type: "number",
        min: 1,
        step: 1,
        required: true,
      },
    ]);
    if (!values) return;
    this.operationsApi.addItem(this.app.selected.id, { description: values.description, quantity: Number(values.quantity) })
      .subscribe({
        next: (item) => {
          this.app.selected.checklist = [...(this.app.selected.checklist || []), item];
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Material adicionado",
            `“${item.description}” foi salvo no checklist.`,
          );
        },
        error: (e) => this.app.showError(e, "Não foi possível adicionar o item."),
      });
  }
}
