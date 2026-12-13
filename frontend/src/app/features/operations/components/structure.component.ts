import { countReportAlert } from "../models/room-counts";
import { roomCountError, roomOccupancy } from "../models/room-counts";
import { firstValueFrom, type Observable } from "rxjs";
import Swal from "sweetalert2";
import { OperationsService } from "../services/operations.service";
import { Component, inject } from "@angular/core";
import { WorkspaceViewModel } from "../../../core/layout/workspace.viewmodel";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatCardModule } from "@angular/material/card";
import { MatIconModule } from "@angular/material/icon";
import { MatTooltipModule } from "@angular/material/tooltip";
import { MatExpansionModule } from "@angular/material/expansion";

@Component({
  selector: "app-structure",
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    MatTooltipModule,
    MatExpansionModule,
  ],
  host: { style: "display: contents" },
  styleUrls: ["./structure.component.scss", "../../../shared/styles/panel-actions.scss"],
  templateUrl: "./structure.component.html",
})
export class StructureComponent {
  readonly app = inject(WorkspaceViewModel);
  private readonly operationsApi = inject(OperationsService);

  mapFloorSpaces(floor: any) {
    return this.app.floorSpaces(floor).filter(
        (space: any) => space.type !== "SALA_COORDENACAO",
    );
  }

  floorRoomSpaces(floor: any) {
    return this.app.floorSpaces(floor).filter((space: any) => space.type === "SALA");
  }

  private async multiFormPopup(
    title: string,
    fields: any[],
  ): Promise<Record<string, string>[] | null> {
    const renderField = (field: any, rowIndex: number) => {
      const label = this.app.escapePopupHtml(field.label);
      const id = `multi-popup-${rowIndex}-${field.name}`;
      let control: string;
      if (field.type === "toggle") {
        const value = String(field.value ?? "false");
        control = `<span class="swal-form-label">${label}</span><input id="${id}" type="hidden" data-field-name="${field.name}" value="${this.app.escapePopupHtml(value)}"><div class="multi-form-toggle" role="group" aria-label="${label}"><button type="button" data-toggle-value="false" aria-pressed="${value === "false"}" class="${value === "false" ? "selected" : ""}">Não</button><button type="button" data-toggle-value="true" aria-pressed="${value === "true"}" class="${value === "true" ? "selected" : ""}">Sim</button></div>`;
      } else if (field.type === "select") {
        const placeholder = field.placeholder
          ? `<option value="" ${field.required ? "disabled" : ""} selected>${this.app.escapePopupHtml(field.placeholder)}</option>`
          : "";
        const options = (field.options || [])
          .map(
            (option: any) =>
              `<option value="${this.app.escapePopupHtml(option.value)}">${this.app.escapePopupHtml(option.label)}</option>`,
          )
          .join("");
        control = `<label class="swal-form-label" for="${id}">${label}</label><select id="${id}" class="swal2-select" data-field-name="${field.name}" ${field.required ? "required" : ""}>${placeholder}${options}</select>`;
      } else {
        control = `<label class="swal-form-label" for="${id}">${label}</label><input id="${id}" class="swal2-input${field.uppercase ? " hierarchy-name" : ""}" type="${field.type || "text"}" data-field-name="${field.name}" ${field.inputmode ? `inputmode="${this.app.escapePopupHtml(field.inputmode)}"` : ""} ${Number.isInteger(field.maxlength) ? `maxlength="${field.maxlength}"` : ""} placeholder="${this.app.escapePopupHtml(field.placeholder || "")}" value="${this.app.escapePopupHtml(field.value ?? "")}" ${field.required ? "required" : ""} ${field.type === "number" ? `min="${field.min ?? 0}" step="${field.step || "any"}"` : ""}>`;
      }
      return `<div class="multi-form-field" data-field-wrapper="${field.name}">${control}</div>`;
    };
    const renderRow = (rowIndex: number) =>
      `<section class="multi-form-row"><div class="multi-form-row-heading"><strong>Cadastro ${rowIndex + 1}</strong><button type="button" class="multi-form-remove-row" aria-label="Remover cadastro">Remover</button></div><div class="multi-form-fields">${fields.map((field) => renderField(field, rowIndex)).join("")}</div></section>`;
    let nextRowIndex = 1;
    const result = await Swal.fire<Record<string, string>[]>({
      title,
      html: `<div class="multi-form-popup"><div class="multi-form-rows">${renderRow(0)}</div><button type="button" class="multi-form-add-row">+ Adicionar outra linha</button></div>`,
      customClass: {
        popup: "swal-form-popup multi-form-popup-modal",
        confirmButton: "save-action",
        cancelButton: "cancel-action",
      },
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: "Salvar tudo",
      cancelButtonText: "Cancelar",
      didOpen: () => {
        const rowsContainer = document.querySelector<HTMLElement>(
          ".swal2-popup .multi-form-rows",
        );
        const attachVisibilityHandlers = (row: HTMLElement) => {
          row.querySelectorAll<HTMLElement>(".multi-form-toggle").forEach(
            (toggle) => {
              toggle.addEventListener("click", (event) => {
                const target = event.target;
                if (!(target instanceof HTMLElement)) return;
                const button = target.closest<HTMLButtonElement>(
                  "[data-toggle-value]",
                );
                const fieldName = toggle
                  .closest<HTMLElement>(".multi-form-field")
                  ?.dataset.fieldWrapper;
                const input = fieldName
                  ? row.querySelector<HTMLInputElement>(
                      `[data-field-name="${fieldName}"]`,
                    )
                  : null;
                if (!button || !input) return;
                input.value = button.dataset.toggleValue || "false";
                toggle
                  .querySelectorAll<HTMLButtonElement>("[data-toggle-value]")
                  .forEach((option) => {
                    const selected =
                      option.dataset.toggleValue === input.value;
                    option.classList.toggle("selected", selected);
                    option.setAttribute("aria-pressed", String(selected));
                  });
                input.dispatchEvent(new Event("change", { bubbles: true }));
              });
            },
          );
          for (const field of fields) {
            const rule = field.visibleWhen || field.hiddenWhen;
            if (!rule) continue;
            const source = row.querySelector<HTMLSelectElement | HTMLInputElement>(
              `[data-field-name="${rule.field}"]`,
            );
            const wrapper = row.querySelector<HTMLElement>(
              `[data-field-wrapper="${field.name}"]`,
            );
            const updateVisibility = () => {
              if (wrapper)
                wrapper.hidden =
                  field.hiddenWhen
                    ? source?.value === rule.value
                    : source?.value !== rule.value;
            };
            source?.addEventListener("change", updateVisibility);
            updateVisibility();
          }
        };
        rowsContainer
          ?.querySelectorAll<HTMLElement>(".multi-form-row")
          .forEach(attachVisibilityHandlers);
        document
          .querySelector<HTMLButtonElement>(".multi-form-add-row")
          ?.addEventListener("click", () => {
            rowsContainer?.insertAdjacentHTML(
              "beforeend",
              renderRow(nextRowIndex++),
            );
            const newRow = rowsContainer?.lastElementChild;
            if (newRow instanceof HTMLElement)
              attachVisibilityHandlers(newRow);
          });
        rowsContainer?.addEventListener("click", (event) => {
          const target = event.target;
          if (!(target instanceof HTMLElement)) return;
          const removeButton = target.closest(".multi-form-remove-row");
          if (!removeButton || rowsContainer.childElementCount <= 1) return;
          removeButton.closest(".multi-form-row")?.remove();
        });
        document
          .querySelector<HTMLInputElement>(
            ".swal2-popup .multi-form-row .swal2-input, .swal2-popup .multi-form-row .swal2-select",
          )
          ?.focus();
      },
      preConfirm: () => {
        const rowsContainer = document.querySelector<HTMLElement>(
          ".swal2-popup .multi-form-rows",
        );
        const rowElements = Array.from(
          rowsContainer?.querySelectorAll<HTMLElement>(".multi-form-row") || [],
        );
        if (!rowElements.length) {
          Swal.showValidationMessage("Adicione ao menos uma linha.");
          return false;
        }
        const validValues: Record<string, string>[] = [];
        for (const [rowIndex, row] of rowElements.entries()) {
          const rowValues: Record<string, string> = {};
          let validRow = true;
          for (const field of fields) {
            const element = row.querySelector<
              HTMLInputElement | HTMLSelectElement
            >(`[data-field-name="${field.name}"]`);
            const value = String(element?.value || "").trim();
            const isHidden =
              row.querySelector<HTMLElement>(
                `[data-field-wrapper="${field.name}"]`,
              )?.hidden || false;
            if (field.required && !value && !isHidden) {
              Swal.showValidationMessage(
                `Preencha o campo ${field.label.toLowerCase()} na linha ${rowIndex + 1}.`,
              );
              validRow = false;
              break;
            }
            if (!isHidden && field.type === "number" && value !== "") {
              const numberValue = Number(value);
              if (
                !Number.isFinite(numberValue) ||
                numberValue < Number(field.min ?? 0) ||
                (field.integer && !Number.isInteger(numberValue))
              ) {
                Swal.showValidationMessage(
                  `${field.label} deve ser um número válido${field.integer ? " inteiro" : ""} e no mínimo ${field.min ?? 0}.`,
                );
                validRow = false;
                break;
              }
            }
            rowValues[field.name] = value;
          }
          if (!validRow) return false;
          validValues.push(rowValues);
        }
        for (const field of fields.filter((item) => item.unique)) {
          const existing = new Set(
            (field.existingValues || []).map((value: any) =>
              String(value ?? "")
                .trim()
                .toLocaleLowerCase(),
            ),
          );
          const seen = new Set<string>();
          for (let index = 0; index < validValues.length; index++) {
            const value = String(validValues[index][field.name] || "")
              .trim()
              .toLocaleLowerCase();
            if (!value) continue;
            if (existing.has(value) || seen.has(value)) {
              Swal.showValidationMessage(
                `${field.label} não pode se repetir nem já estar cadastrado (linha ${index + 1}).`,
              );
              return false;
            }
            seen.add(value);
          }
        }
        return validValues;
      },
    });
    return result.isConfirmed ? result.value || null : null;
  }

  private async createRowsSequentially<T>(
    rows: Record<string, string>[],
    entityName: string,
    request: (values: Record<string, string>) => Observable<T>,
    onCreated: (created: T, values: Record<string, string>) => void,
  ): Promise<T[] | null> {
    const created: T[] = [];
    for (const values of rows) {
      let result: T;
      try {
        result = await firstValueFrom(request(values));
      } catch (error) {
        const progress =
          created.length === 0
            ? "Nenhum item foi criado."
            : `${created.length} ${created.length === 1 ? "item foi criado" : "itens foram criados"} antes da falha.`;
        this.app.showError(
          error,
          `Não foi possível concluir o cadastro de ${entityName}. ${progress}`,
        );
        return null;
      }
      created.push(result);
      onCreated(result, values);
    }
    return created;
  }

  unassignedParticipants() {
    return (this.app.selected?.participations || []).filter(
      (p: any) => !(p.assignments || []).length && !this.app.isAssistant(p),
    );
  }

  spaceAssignedCount(space: any) {
    return new Set(
      (this.app.selected?.participations || [])
        .filter((participant: any) =>
          (participant.assignments || []).some(
            (assignment: any) =>
              assignment.spaceId === space.id ||
              assignment.space?.id === space.id,
          ),
        )
        .map((participant: any) => participant.id || participant.userId),
    ).size;
  }

  readonly spaceStudentOccupancy = roomOccupancy;

  buildingAllocationSummary(building: any) {
    const spaces = (building.floors || []).flatMap((floor: any) =>
      this.app.floorSpaces(floor).filter(
        (space: any) => space.type !== "SALA_COORDENACAO",
      ),
    );
    const needed = spaces.reduce(
      (total: number, space: any) => total + Number(space.requiredStaff || 0),
      0,
    );
    const assigned = spaces.reduce(
      (total: number, space: any) => total + this.spaceAssignedCount(space),
      0,
    );
    return `${assigned}/${needed} alocados`;
  }

  floorAllocationSummary(floor: any) {
    const spaces = this.app.floorSpaces(floor).filter(
      (space: any) => space.type !== "SALA_COORDENACAO",
    );
    const needed = spaces.reduce(
      (total: number, space: any) => total + Number(space.requiredStaff || 0),
      0,
    );
    const assigned = spaces.reduce(
      (total: number, space: any) => total + this.spaceAssignedCount(space),
      0,
    );
    return `${assigned}/${needed} alocados`;
  }

  async addVenue() {
    const values = await this.app.formPopup("Cadastrar unidade", [
      { name: "name", label: "Nome da unidade", required: true, uppercase: true },
      { name: "address", label: "Endereço" },
      { name: "notes", label: "Observações" },
    ]);
    if (!values) return;
    this.operationsApi.addVenue(this.app.selected.id, {
          name: values.name,
          address: values.address || undefined,
          notes: values.notes || undefined,
        })
      .subscribe({
        next: (r) => {
          this.app.selected.venues = [
            ...(this.app.selected.venues || []),
            { ...r, buildings: [], floors: [] },
          ];
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Unidade cadastrada",
            `${r.name} foi adicionada ao evento.`,
          );
        },
        error: (e) =>
          this.app.showError(e, "Não foi possível cadastrar a unidade."),
      });
  }

  editVenue(venue: any) {
    this.app.editingVenueId = venue.id;
    this.app.editingVenueName = venue.name;
    this.app.editingVenueAddress = venue.address || "";
    this.app.editingVenueNotes = venue.notes || "";
  }

  cancelEditVenue() {
    this.app.editingVenueId = null;
    this.app.editingVenueName = "";
    this.app.editingVenueAddress = "";
    this.app.editingVenueNotes = "";
  }

  saveVenue(venue: any) {
    this.operationsApi.saveVenue(this.app.selected.id, venue.id, {
          name: this.app.editingVenueName.trim(),
          address: this.app.editingVenueAddress.trim() || undefined,
          notes: this.app.editingVenueNotes.trim() || undefined,
        })
      .subscribe({
        next: (r) => {
          Object.assign(venue, r);
          this.cancelEditVenue();
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Unidade / prédio atualizada",
            `${r.name} foi salva.`,
          );
        },
        error: (e) => this.app.showError(e, "Não foi possível atualizar o local."),
      });
  }

  async deleteVenue(venue: any) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Excluir unidade / prédio?",
      text: `${venue.name}, seus andares, setores e ambientes serão removidos. Alocações desses espaços também serão apagadas.`,
      showCancelButton: true,
      confirmButtonText: "Excluir unidade / prédio",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!confirmation.isConfirmed) return;
    this.operationsApi.deleteVenue(this.app.selected.id, venue.id)
      .subscribe({
        next: () => {
          this.app.selected.venues = this.app.selected.venues.filter(
            (v: any) => v.id !== venue.id,
          );
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Unidade / prédio excluída",
            `${venue.name} foi removida.`,
          );
        },
        error: (e) => this.app.showError(e, "Não foi possível excluir o local."),
      });
  }

  async addBuilding(venue: any) {
    const eventId = this.app.selected.id;
    const values = await this.multiFormPopup(`Adicionar prédios em ${venue.name}`, [
      {
        name: "name",
        label: "Nome do prédio",
        placeholder: "Ex.: Prédio A",
        required: true,
        uppercase: true,
        unique: true,
        existingValues: (venue.buildings || []).map((building: any) => building.name),
      },
    ]);
    if (!values) return;
    const created = await this.createRowsSequentially(
      values,
      "prédios",
      (row) =>
        this.operationsApi.addBuilding(eventId, venue.id, { name: row.name }),
      (building) => {
        venue.buildings = [
          ...(venue.buildings || []),
          { ...building, floors: [] },
        ];
      },
    );
    if (!created) return;
    this.app.successAlert(
      "Prédios cadastrados",
      `${created.length} ${created.length === 1 ? "prédio foi adicionado" : "prédios foram adicionados"} a ${venue.name}.`,
    );
  }

  editBuilding(building: any) {
    this.app.editingBuildingId = building.id;
    this.app.editingBuildingName = building.name;
  }

  cancelEditBuilding() {
    this.app.editingBuildingId = null;
    this.app.editingBuildingName = "";
  }

  saveBuilding(venue: any, building: any) {
    this.operationsApi.saveBuilding(this.app.selected.id, venue.id, building.id, { name: this.app.editingBuildingName.trim() })
      .subscribe({
        next: (r) => {
          Object.assign(building, r);
          this.cancelEditBuilding();
          this.app.refreshSelectedEvent();
          this.app.successAlert("Prédio atualizado", `${r.name} foi salvo.`);
        },
        error: (e) => this.app.showError(e, "Não foi possível atualizar o prédio."),
      });
  }

  async deleteBuilding(venue: any, building: any) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Excluir prédio?",
      text: `${building.name}, seus andares, setores e ambientes serão removidos, junto com as alocações correspondentes.`,
      showCancelButton: true,
      confirmButtonText: "Excluir prédio",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!confirmation.isConfirmed) return;
    this.operationsApi.deleteBuilding(this.app.selected.id, venue.id, building.id)
      .subscribe({
        next: () => {
          venue.buildings = venue.buildings.filter(
            (item: any) => item.id !== building.id,
          );
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Prédio excluído",
            `${building.name} foi removido.`,
          );
        },
        error: (e) => this.app.showError(e, "Não foi possível excluir o prédio."),
      });
  }

  async addFloor(building: any) {
    const eventId = this.app.selected.id;
    const values = await this.multiFormPopup(
      `Adicionar andares / pavimentos em ${building.name}`,
      [
        {
          name: "name",
          label: "Nome do andar / pavimento",
          placeholder: "Ex.: 1º andar",
          required: true,
          uppercase: true,
          unique: true,
          existingValues: (building.floors || []).map((floor: any) => floor.name),
        },
        {
          name: "code",
          label: "Código do pavimento",
          placeholder: "Ex.: A01",
          unique: true,
          existingValues: (building.floors || []).map((floor: any) => floor.code),
        },
      ],
    );
    if (!values) return;
    const created = await this.createRowsSequentially(
      values,
      "andares / pavimentos",
      (row) =>
        this.operationsApi.addFloor(eventId, building.id, { name: row.name, code: row.code || undefined }),
      (floor) => {
        building.floors = [
          ...(building.floors || []),
          { ...floor, spaces: [] },
        ];
      },
    );
    if (!created) return;
    this.app.successAlert(
      "Andares / pavimentos cadastrados",
      `${created.length} ${created.length === 1 ? "andar foi adicionado" : "andares foram adicionados"} a ${building.name}.`,
    );
  }

  editFloor(floor: any) {
    this.app.editingFloorId = floor.id;
    this.app.editingFloorName = floor.name;
    this.app.editingFloorCode = floor.code || "";
  }

  cancelEditFloor() {
    this.app.editingFloorId = null;
    this.app.editingFloorName = "";
    this.app.editingFloorCode = "";
  }

  saveFloor(building: any, floor: any) {
    this.operationsApi.saveFloor(this.app.selected.id, building.id, floor.id, {
          name: this.app.editingFloorName.trim(),
          code: this.app.editingFloorCode.trim() || undefined,
        })
      .subscribe({
        next: (r) => {
          Object.assign(floor, r);
          this.cancelEditFloor();
          this.app.refreshSelectedEvent();
          this.app.successAlert("Andar atualizado", `${r.name} foi salvo.`);
        },
        error: (e) => this.app.showError(e, "Não foi possível atualizar o andar."),
      });
  }

  async deleteFloor(building: any, floor: any) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Excluir andar / pavimento?",
      text: `${floor.name}, seus setores e ambientes serão removidos. Alocações desses espaços também serão apagadas.`,
      showCancelButton: true,
      confirmButtonText: "Excluir andar / pavimento",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!confirmation.isConfirmed) return;
    this.operationsApi.deleteFloor(this.app.selected.id, building.id, floor.id)
      .subscribe({
        next: () => {
          building.floors = building.floors.filter(
            (f: any) => f.id !== floor.id,
          );
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Andar / pavimento excluído",
            `${floor.name} foi removido.`,
          );
        },
        error: (e) => this.app.showError(e, "Não foi possível excluir o andar."),
      });
  }

  async addSpace(floor: any) {
    const eventId = this.app.selected.id;
    const values = await this.multiFormPopup(`Adicionar ambientes em ${floor.name}`, [
      {
        name: "name",
        label: "Nome do ambiente",
        placeholder: "Ex.: Sala 101",
        required: true,
        uppercase: true,
        unique: true,
        existingValues: this.app.floorSpaces(floor).map((space: any) => space.name),
      },
      {
        name: "type",
        label: "Tipo de ambiente",
        type: "select",
        required: true,
        options: [
          { value: "SALA", label: "Sala" },
          { value: "CORREDOR", label: "Corredor" },
          { value: "BANHEIRO", label: "Banheiro" },
          { value: "SALA_COORDENACAO", label: "Sala de coordenação" },
        ],
      },
      {
        name: "studentCapacity",
        label: "Total inicial de candidatos",
        type: "number",
        min: 0,
        step: 1,
        value: 0,
        integer: true,
        visibleWhen: { field: "type", value: "SALA" },
      },
      {
        name: "hasAdditionalTime",
        label: "Tempo adicional",
        type: "toggle",
        value: "false",
        visibleWhen: { field: "type", value: "SALA" },
      },
      {
        name: "requiredStaff",
        label: "Equipe necessária",
        type: "number",
        min: 0,
        step: 1,
        integer: true,
        hiddenWhen: { field: "type", value: "SALA_COORDENACAO" },
      },
      {
        name: "participationId",
        label: "Membro da equipe para alocar agora (opcional)",
        type: "select",
        placeholder: "Não alocar agora",
        options: (this.app.selected.participations || [])
          .filter((p: any) => !(p.assignments || []).length && !this.app.isAssistant(p))
          .map((p: any) => ({
            value: p.id,
            label: p.user?.name || "Membro da equipe",
          })),
        unique: true,
        hiddenWhen: { field: "type", value: "SALA_COORDENACAO" },
      },
    ]);
    if (!values) return;
    const created = await this.createRowsSequentially(
      values,
      "ambientes",
      (row) =>
        this.operationsApi.addSpace(eventId, floor.id, {
            name: row.name,
            type: row.type,
            requiredStaff:
              row.type === "SALA_COORDENACAO" || row.requiredStaff === ""
                ? 0
                : Number(row.requiredStaff),
            studentCapacity:
              row.type === "SALA" ? Number(row.studentCapacity || 0) : 0,
            hasAdditionalTime:
              row.type === "SALA" && row.hasAdditionalTime === "true",
            participationId:
              row.type === "SALA_COORDENACAO"
                ? undefined
                : row.participationId || undefined,
          }),
      (space, row) => {
        floor.spaces = [...(floor.spaces || []), space];
        if (
          this.app.selected?.id !== eventId ||
          row.type === "SALA_COORDENACAO" ||
          !row.participationId
        )
          return;
        const assignment = space.assignments?.find(
          (item: any) => item.participationId === row.participationId,
        );
        const participant = this.app.selected.participations?.find(
          (item: any) => item.id === row.participationId,
        );
        if (assignment && participant)
          participant.assignments = [
            ...(participant.assignments || []),
            assignment,
          ];
      },
    );
    if (!created) return;
    const assignmentsCreated = values.some(
      (row) => row.type !== "SALA_COORDENACAO" && row.participationId,
    );
    this.app.successAlert(
      "Ambientes cadastrados",
      `${created.length} ${created.length === 1 ? "ambiente foi adicionado" : "ambientes foram adicionados"} a ${floor.name}.${assignmentsCreated ? " As alocações selecionadas também foram criadas." : ""}`,
    );
  }

  async registerFloorRoomStudentCounts(floor: any) {
    const rooms = this.floorRoomSpaces(floor);
    if (!rooms.length) return;
    const countFields = [
      { key: "studentsPresent", label: "Presentes" },
      { key: "studentsAbsent", label: "Ausentes" },
      { key: "studentsIncluded", label: "Incluídos" },
      { key: "studentsTransferred", label: "Transferidos" },
    ] as const;
    const inputId = (spaceId: string, field: string) =>
      `floor-room-${spaceId}-${field}`;
    const rows = rooms
      .map(
        (space: any) => `<tr>
          <th scope="row">${this.app.escapePopupHtml(space.name)}</th>
          <td class="number">${Number(space.studentCapacity || 0)}</td>
          ${countFields
            .map(
              ({ key }) => `<td>
                <input
                  id="${this.app.escapePopupHtml(inputId(space.id, key))}"
                  class="room-count-input"
                  type="number"
                  min="0"
                  step="1"
                  value="${Number(space[key] || 0)}"
                  aria-label="${this.app.escapePopupHtml(`${space.name} - ${countFields.find((field) => field.key === key)?.label}`)}"
                >
              </td>`,
            )
            .join("")}
          <td class="number"><output aria-live="polite">${roomOccupancy(space)}</output></td>
        </tr>`,
      )
      .join("");
    const result = await Swal.fire<any>({
      title: `Registrar Quantitativo - ${this.app.escapePopupHtml(floor.name)}`,
      html: `<p class="room-count-hint">Presentes + ausentes devem somar o total inicial da sala. Total final = total inicial + inclusões − transferências.</p>
        <p class="room-count-hint">Após o registro de todas as salas de todos os andares, a banca recebe os totais pelo WhatsApp. Correções só geram novo envio se alterarem os totais.</p>
        <div class="room-count-table-wrap">
          <table class="room-count-table">
            <thead>
              <tr>
                <th scope="col">Sala</th>
                <th scope="col">Total inicial</th>
                <th scope="col">Presentes</th>
                <th scope="col">Ausentes</th>
                <th scope="col">Incluídos</th>
                <th scope="col">Transferidos</th>
                <th scope="col">Total final</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`,
      customClass: {
        popup: "swal-form-popup floor-room-count-popup",
        confirmButton: "save-action",
        cancelButton: "cancel-action",
      },
      showCancelButton: true,
      confirmButtonText: "Salvar quantitativos",
      cancelButtonText: "Cancelar",
      focusConfirm: false,
      didOpen: (popup) => {
        popup.querySelectorAll("tbody tr").forEach((row) => {
          const inputs = row.querySelectorAll<HTMLInputElement>(".room-count-input");
          const output = row.querySelector("output");
          row.addEventListener("input", () => {
            const counts = Object.fromEntries(countFields.map(({ key }, i) => [key, Number(inputs[i].value)]));
            if (output) output.value = String(roomOccupancy(counts));
          });
        });
        popup.querySelector<HTMLInputElement>(".room-count-input")?.focus();
      },
      preConfirm: () => {
        const entries: any[] = [];
        for (const space of rooms) {
          const counts: Record<string, number> = {};
          for (const field of countFields) {
            const input = document.getElementById(
              inputId(space.id, field.key),
            ) as HTMLInputElement | null;
            const value = Number(input?.value.trim() || 0);
            if (
              input?.validity.badInput ||
              !Number.isSafeInteger(value) ||
              value < 0 ||
              value > 2147483647
            ) {
              Swal.showValidationMessage(
                `${field.label} em ${this.app.escapePopupHtml(space.name)} deve ser um inteiro igual ou maior que zero.`,
              );
              return false;
            }
            counts[field.key] = value;
          }
          const error = roomCountError(Number(space.studentCapacity ?? 0), counts);
          if (error) {
            Swal.showValidationMessage(`Em ${this.app.escapePopupHtml(space.name)}, ${error}`);
            return false;
          }
          entries.push({ spaceId: space.id, ...counts });
        }
        return entries;
      },
    });
    if (!result.isConfirmed || !Array.isArray(result.value)) return;
    this.operationsApi.registerFloorRoomStudentCounts(this.app.selected.id, floor.id, { rooms: result.value })
      .subscribe({
        next: ({ rooms: updatedRooms, report }) => {
          const roomById = new Map(
            updatedRooms.map((space) => [space.id, space]),
          );
          for (const space of rooms) {
            const updated = roomById.get(space.id);
            if (updated) Object.assign(space, updated);
          }
          this.app.selected.venues = [...this.app.selected.venues];
          this.app.refreshSelectedEvent();
          const alert = countReportAlert(report);
          const pdf = report.pdf;
          if (!pdf) {
            const text = pdf === null ? alert.text + " Não foi possível gerar o PDF." : alert.text;
            void Swal.fire({ ...alert, text, confirmButtonText: "OK" });
            return;
          }
          const link = document.createElement("a");
          link.href = `data:application/pdf;base64,${pdf}`;
          link.download = `relatorio-presenca-${Date.now()}.pdf`;
          link.click();
          void Swal.fire({
            ...alert,
            confirmButtonText: "OK",
            showDenyButton: true,
            denyButtonText: "Baixar PDF",
            denyButtonColor: "#006e69",
            preDeny: () => { link.click(); return false; },
          });
        },
        error: (error) =>
          this.app.showError(
            error,
            "Não foi possível registrar os quantitativos das salas.",
          ),
      });
  }

  editSpace(space: any) {
    this.app.editingSpaceId = space.id;
    this.app.editingSpaceName = space.name;
    this.app.editingSpaceType = space.type;
    this.app.editingSpaceStaff = space.requiredStaff;
    this.app.editingSpaceCapacity = space.studentCapacity || 0;
    this.app.editingSpaceHasAdditionalTime = space.hasAdditionalTime === true;
    this.app.editingSpaceParticipantId = "";
  }

  cancelEditSpace() {
    this.app.editingSpaceId = null;
    this.app.editingSpaceName = "";
    this.app.editingSpaceStaff = 0;
    this.app.editingSpaceCapacity = 0;
    this.app.editingSpaceHasAdditionalTime = false;
    this.app.editingSpaceParticipantId = "";
  }

  saveSpace(floor: any, space: any) {
    const isCoordinatorSpace =
      this.app.editingSpaceType === "SALA_COORDENACAO";
    const payload = {
      name: this.app.editingSpaceName.trim(),
      type: this.app.editingSpaceType,
      requiredStaff: isCoordinatorSpace ? 0 : Number(this.app.editingSpaceStaff),
      studentCapacity: Number(this.app.editingSpaceCapacity),
      hasAdditionalTime:
        this.app.editingSpaceType === "SALA" &&
        this.app.editingSpaceHasAdditionalTime,
      participationId: isCoordinatorSpace
        ? undefined
        : this.app.editingSpaceParticipantId || undefined,
    };
    this.operationsApi.saveSpace(this.app.selected.id, floor.id, space.id, payload)
      .subscribe({
        next: (r) => {
          Object.assign(space, r);
          this.cancelEditSpace();
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Espaço atualizado",
            isCoordinatorSpace
              ? `${r.name} foi salvo sem equipe necessária ou participante alocado.`
              : `${r.name} foi salvo.`,
          );
        },
        error: (e) => this.app.showError(e, "Não foi possível atualizar o espaço."),
      });
  }

  async deleteSpace(floor: any, space: any) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Excluir ambiente?",
      text: `${space.name} será removido e as alocações deste espaço serão apagadas.`,
      showCancelButton: true,
      confirmButtonText: "Excluir ambiente",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!confirmation.isConfirmed) return;
    this.operationsApi.deleteSpace(this.app.selected.id, floor.id, space.id)
      .subscribe({
        next: () => {
          floor.spaces = floor.spaces.filter((s: any) => s.id !== space.id);
          this.app.refreshSelectedEvent();
          this.app.successAlert("Ambiente excluído", `${space.name} foi removido.`);
        },
        error: (e) => this.app.showError(e, "Não foi possível excluir o ambiente."),
      });
  }

  private roomStudentReportSpaces() {
    return (this.app.selected?.venues || [])
      .flatMap((venue: any) =>
        this.app.sortedBuildings(venue).flatMap((building: any) =>
          this.app.sortedFloors(building).flatMap((floor: any) =>
            this.app.floorSpaces(floor)
              .filter((space: any) => space.type === "SALA")
              .map((space: any) => ({
                ...space,
                location: [
                  venue.name,
                  building.name || "Prédio não informado",
                  floor.name,
                  space.name,
                ]
                  .filter(Boolean)
                  .join(" · "),
              })),
          ),
        ),
      )
      .sort((first: any, second: any) =>
        String(first.location).localeCompare(String(second.location), "pt-BR", {
          numeric: true,
          sensitivity: "base",
        }),
      );
  }

  printRoomStudentReport() {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      this.app.showError(
        null,
        "Não foi possível abrir o relatório. Permita pop-ups para este site e tente novamente.",
      );
      return;
    }

    const event = this.app.selected || {};
    const dateValue = event.date ? new Date(event.date) : null;
    const eventDate =
      dateValue && !Number.isNaN(dateValue.getTime())
        ? dateValue.toLocaleDateString("pt-BR", { timeZone: "UTC" })
        : "Não informada";
    const rooms = this.roomStudentReportSpaces();
    const totals = rooms.reduce(
      (sum: any, room: any) => ({
        studentCapacity: sum.studentCapacity + Number(room.studentCapacity || 0),
        studentsPresent: sum.studentsPresent + Number(room.studentsPresent || 0),
        studentsAbsent: sum.studentsAbsent + Number(room.studentsAbsent || 0),
        studentsIncluded: sum.studentsIncluded + Number(room.studentsIncluded || 0),
        studentsTransferred:
          sum.studentsTransferred + Number(room.studentsTransferred || 0),
      }),
      {
        studentCapacity: 0,
        studentsPresent: 0,
        studentsAbsent: 0,
        studentsIncluded: 0,
        studentsTransferred: 0,
      },
    );
    const rows = rooms
      .map(
        (room: any) => `<tr>
          <td>${this.app.escapePopupHtml(room.location)}</td>
          <td class="number">${Number(room.studentCapacity || 0)}</td>
          <td class="number">${Number(room.studentsPresent || 0)}</td>
          <td class="number">${Number(room.studentsAbsent || 0)}</td>
          <td class="number">${Number(room.studentsIncluded || 0)}</td>
          <td class="number">${Number(room.studentsTransferred || 0)}</td>
        </tr>`,
      )
      .join("");
    const eventName = this.app.escapePopupHtml(event.name || "Evento");
    const html = `<!doctype html>
      <html lang="pt-BR">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Relatório de alunos por sala - ${eventName}</title>
          <style>
            @page { size: A4 landscape; margin: 14mm; }
            * { box-sizing: border-box; }
            body { color: #172b4d; font: 12px Arial, sans-serif; margin: 0; }
            h1 { font-size: 20px; margin: 0 0 5px; }
            .subtitle { color: #526179; font-size: 13px; margin: 0 0 16px; }
            .totals { display: grid; gap: 8px; grid-template-columns: repeat(5, 1fr); margin: 0 0 18px; }
            .total { border: 1px solid #cbd5e1; padding: 10px; }
            .total strong { display: block; font-size: 17px; margin-top: 4px; }
            table { border-collapse: collapse; table-layout: fixed; width: 100%; }
            thead { display: table-header-group; }
            tfoot { display: table-row-group; }
            tr { break-inside: avoid; page-break-inside: avoid; }
            th, td { border: 1px solid #94a3b8; padding: 8px; text-align: left; }
            th { background: #eef2f7; font-size: 11px; text-transform: uppercase; }
            th:first-child { width: 46%; }
            th:not(:first-child) { width: 10.8%; }
            td.number { text-align: center; }
            tfoot th, tfoot td { background: #eef2f7; font-weight: 700; }
            @media screen { body { margin: 20px auto; max-width: 260mm; } }
          </style>
        </head>
        <body>
          <h1>Relatório de alunos por sala</h1>
          <p class="subtitle">${eventName} · Data: ${this.app.escapePopupHtml(eventDate)}</p>
          <section class="totals">
            <div class="total">Total inicial<strong>${totals.studentCapacity}</strong></div>
            <div class="total">Presentes<strong>${totals.studentsPresent}</strong></div>
            <div class="total">Ausentes<strong>${totals.studentsAbsent}</strong></div>
            <div class="total">Incluídos<strong>${totals.studentsIncluded}</strong></div>
            <div class="total">Transferidos<strong>${totals.studentsTransferred}</strong></div>
          </section>
          <table>
            <thead>
              <tr>
                <th>Sala / localização</th>
                <th>Total inicial</th>
                <th>Presentes</th>
                <th>Ausentes</th>
                <th>Incluídos</th>
                <th>Transferidos</th>
              </tr>
            </thead>
            <tbody>
              ${rows || `<tr><td colspan="6">Nenhuma sala cadastrada no mapa do local.</td></tr>`}
            </tbody>
            <tfoot>
              <tr>
                <th>Total geral</th>
                <td class="number">${totals.studentCapacity}</td>
                <td class="number">${totals.studentsPresent}</td>
                <td class="number">${totals.studentsAbsent}</td>
                <td class="number">${totals.studentsIncluded}</td>
                <td class="number">${totals.studentsTransferred}</td>
              </tr>
            </tfoot>
          </table>
        </body>
      </html>`;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    window.setTimeout(() => {
      if (!printWindow.closed) printWindow.print();
    }, 250);
  }
}
