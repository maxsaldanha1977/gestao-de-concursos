import { scaleRows } from "../models/scale-rows";
import { MatTabsModule } from "@angular/material/tabs";
import { mailbagActionLabel, mailbagStage } from "../models/mailbag-stage";
import { MailbagPhotoComponent } from "../components/mailbag-photo.component";
import { MatDialog } from "@angular/material/dialog";
import { MailbagDialogComponent } from "../components/mailbag-dialog.component";
import type { StepAction } from "../models/coordination";
import { CoordinationComponent } from "../components/coordination.component";
import { finalize } from "rxjs";
import Swal from "sweetalert2";
import { OperationsService } from "../services/operations.service";
import { AfterViewInit, Component, viewChildren, inject, ViewChild } from "@angular/core";
import { WorkspaceViewModel } from "../../../core/layout/workspace.viewmodel";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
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
  imports: [MailbagPhotoComponent,
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatTabsModule,
    MatIconModule,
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
      this.mailbagTab = action === "dispatch" ? 1 : 0;
      this.app.navigateToCrud("mailbags");
      if (action === "receipt" && event.operationStatus === "EM_ANDAMENTO" &&
          event.mailbags && !mailbagStage(event.mailbags, "ABERTURA").complete) {
        this.openMailbagPopup();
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
    const event = this.app.selected;
    const members = new Map<string, string[]>();
    for (const participation of event?.participations || []) {
      const spaces = new Set<string>();
      for (const assignment of participation.assignments || []) {
        const id = assignment.spaceId || assignment.space?.id;
        if (id) spaces.add(id);
      }
      for (const id of spaces) {
        const names = members.get(id) || [];
        names.push(participation.user?.name || "Membro da equipe");
        members.set(id, names);
      }
    }
    return (event?.venues || []).map((venue: any) => ({
      name: venue.name,
      buildings: this.app.sortedBuildings(venue).map(building => ({
        name: building.name,
        rows: scaleRows(this.app.sortedFloors(building).map(floor => ({
          name: floor.name,
          spaces: this.app.floorSpaces(floor).filter(space => space.type !== "SALA_COORDENACAO").map(space => ({
            name: String(space.name || "").trim().toLocaleUpperCase("pt-BR") || "AMBIENTE",
            participants: members.get(space.id) || [],
          })),
        }))),
      })).filter(building => building.rows.length > 0),
    })).filter((venue: { buildings: unknown[] }) => venue.buildings.length > 0);
  }

  hasClosingCheck(bag: any) {
    return (bag.checks || []).some((c: any) => c.stage === "FECHAMENTO");
  }

  getMailbagCheck(bag: any, stage: string) {
    return (bag.checks || []).find((check: any) => check.stage === stage);
  }

  changingStatus = false;

  startEventOperation() {
    const id = this.app.selected.id;
    if (this.changingStatus) return;
    this.changingStatus = true;
    this.operationsApi.startEventOperation(id, {})
      .pipe(finalize(() => this.changingStatus = false))
      .subscribe({
        next: (r) => {
          if (this.app.selected?.id !== id) return;
          Object.assign(this.app.selected, r);
          this.app.refreshSelectedEvent();
          this.app.successAlert("Evento iniciado", "A operação foi aberta.");
        },
        error: (e) => this.app.showError(e, "Não foi possível iniciar o evento."),
      });
  }

  private readonly photoInputs = viewChildren(MailbagPhotoComponent);

  get readingPhoto() {
    return this.photoInputs().some(photo => photo.reading());
  }

  editMailbagCheck(check: any) {
    this.app.editingMailbagCheckId = check.id;
    this.app.mailbagCheckDraft = {
      correctionReason: "",
      sealStatus: check.sealStatus || "INTEGRO",
      observation: check.observation || "",
      occurrence: check.occurrence || "",
      photoData: check.photoData || "",
      sealPhotoData: check.sealPhotoData || undefined,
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
      `<p><strong>Malote:</strong> ${this.app.escapePopupHtml(check.volumeCode || bag.labelId)}</p>`,
      `<p><strong>Estado do lacre:</strong> ${this.app.escapePopupHtml(check.sealStatus)}</p>`,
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
      didOpen: popup => {
        const content = popup.querySelector(".swal2-html-container");
        for (const [src, title] of [[check.photoData, check.volumeCode ? "Etiqueta" : "Foto original"], [check.sealPhotoData, "Lacre"]]) {
          if (!src) continue;
          const image = new Image();
          image.src = src;
          image.alt = title;
          image.style.maxWidth = "100%";
          content?.append(document.createElement("hr"), title, image);
        }
      },
      confirmButtonText: "Fechar",
    });
  }

  saveMailbagCheck(bag: any, check: any) {
    if (this.readingPhoto) return;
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

  mailbagTab = 0;
  readonly mailbagStage = mailbagStage;
  readonly mailbagActionLabel = mailbagActionLabel;

  private readonly dialog = inject(MatDialog);

  openMailbagPopup(sending = false) {
    const { id: eventId, mailbags, operationStatus } = this.app.selected;
    if (!mailbags || this.restarting || operationStatus !== "EM_ANDAMENTO" || !this.app.mailbagsEnabled) return;
    const receipt = mailbagStage(mailbags, "ABERTURA");
    const stage = sending ? mailbagStage(mailbags, "FECHAMENTO") : receipt;
    if (stage.complete || (sending && (!receipt.complete || !stage.available.length))) return;
    if (sending) {
      this.app.expandedPanels.mailbags = true;
      this.mailbagTab = 1;
    }
    const ref = this.dialog.open(MailbagDialogComponent, {
      width: "680px", maxWidth: "calc(100vw - 24px)", maxHeight: "calc(100dvh - 24px)",
      data: {
        eventId,
        bags: sending ? stage.available.map(bag => ({
          id: bag.id, labelId: bag.labelId,
          openingStatus: this.getMailbagCheck(bag, "ABERTURA")?.sealStatus,
        })) : undefined,
        total: stage.total, max: sending ? receipt.total : 999,
        used: stage.entries.map(entry => entry.code),
      },
    });
    ref.afterClosed().subscribe(code => {
      if (!code || this.app.selected?.id !== eventId) return;
      this.mailbagTab = sending ? 1 : 0;
      this.app.refreshSelectedEvent();
      this.app.successAlert(sending ? "Envio registrado" : "Recebimento registrado", `Sacola ${code} registrada.`);
    });
  }

  restarting = false;
  historyLoading = false;
  historyEventId?: string;
  archivedBags: any[] = [];

  toggleArchivedBags() {
    const id = this.app.selected.id;
    this.archivedBags = [];
    if (this.historyEventId === id) {
      this.historyEventId = undefined;
      return;
    }
    this.historyLoading = true;
    this.operationsApi.loadMailbags(id, true).pipe(finalize(() => this.historyLoading = false))
      .subscribe({
        next: bags => {
          if (this.app.selected?.id !== id) return;
          this.historyEventId = id;
          this.archivedBags = bags;
        },
        error: e => this.app.showError(e, "Não foi possível consultar o histórico."),
      });
  }

  async restartMailbags(stage: "ABERTURA" | "FECHAMENTO") {
    if (this.restarting) return;
    const event = this.app.selected;
    const checkIds = event.mailbags.flatMap((bag: any) => bag.checks
      .filter((check: any) => check.stage === stage).map((check: any) => check.id));
    const receipt = stage === "ABERTURA";
    const name = receipt ? "recebimento" : "envio";
    const result = await Swal.fire({
      title: `Reiniciar ${name}?`,
      text: `Todas as conferências de ${name} e suas fotos ficarão no histórico. ` +
        (receipt ? "Você poderá informar novamente a quantidade recebida."
          : "O recebimento será mantido. Você poderá informar novamente a quantidade a devolver."),
      icon: "warning", showCancelButton: true, focusCancel: true,
      confirmButtonText: `Reiniciar ${name}`, cancelButtonText: "Cancelar",
    });
    if (!result.isConfirmed || this.app.selected?.id !== event.id) return;
    this.restarting = true;
    this.operationsApi.restartMailbags(event.id, stage, checkIds)
      .pipe(finalize(() => this.restarting = false))
      .subscribe({
        next: () => {
          if (this.app.selected?.id !== event.id) return;
          this.cancelEditMailbagCheck();
          this.historyEventId = undefined;
          this.archivedBags = [];
          this.app.selected.mailbags = undefined;
          this.app.refreshSelectedEvent();
          this.app.successAlert(receipt ? "Recebimento reiniciado" : "Envio reiniciado",
            "As conferências anteriores estão no histórico de reinícios.");
        },
        error: e => this.app.showError(e, `Não foi possível reiniciar o ${name}.`),
      });
  }

  finishEventOperation() {
    const id = this.app.selected.id;
    if (this.changingStatus) return;
    this.changingStatus = true;
    this.operationsApi.finishEventOperation(id, {})
      .pipe(finalize(() => this.changingStatus = false))
      .subscribe({
        next: (r) => {
          if (this.app.selected?.id !== id) return;
          Object.assign(this.app.selected, r);
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Evento encerrado",
            "Operação finalizada.",
          );
        },
        error: (e) => this.app.showError(e, "Não foi possível encerrar o evento."),
      });
  }

  async reopenEventOperation() {
    const id = this.app.selected.id;
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Reabrir evento?",
      text: "O evento voltará para Não iniciado. Os registros serão preservados.",
      showCancelButton: true,
      confirmButtonText: "Reabrir evento",
      cancelButtonText: "Cancelar",
    });
    if (!confirmation.isConfirmed || this.app.selected?.id !== id || this.changingStatus) return;
    this.changingStatus = true;
    this.operationsApi.reopenEventOperation(id, {})
      .pipe(finalize(() => this.changingStatus = false))
      .subscribe({
        next: (event) => {
          if (this.app.selected?.id !== id) return;
          Object.assign(this.app.selected, event);
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Evento reaberto",
            "O status voltou para Não iniciado e o histórico foi preservado.",
          );
        },
        error: (e) => this.app.showError(e, "Não foi possível reabrir o evento."),
      });
  }

  printScale() {
    if (!this.scaleVenues.length) {
      void Swal.fire({
        icon: "info",
        title: "Nenhum ambiente com alocação",
        text: "Aloque pelo menos um membro da equipe para exportar a escala.",
      });
      return;
    }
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
