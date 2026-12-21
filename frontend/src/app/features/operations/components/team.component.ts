import { participantControls } from "../../participants/models/roster-form";
import { ErrorStateMatcher } from "@angular/material/core";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { DashboardService } from "../../dashboard/services/dashboard.service";
import { PhoneNumberComponent } from "../../../shared/components/phone-number.component";
import { DialCodeComponent } from "../../../shared/components/dial-code.component";
import { whatsappDigits } from "../../../shared/phone-country";
import { bindPopupMask, rawValue } from "../../../shared/input-mask";
import { InputMaskDirective } from "../../../shared/input-mask.directive";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { EMPTY, finalize, concatMap, filter, fromEvent, merge, startWith, switchMap, timer } from "rxjs";
import Swal from "sweetalert2";
import { OperationsService } from "../services/operations.service";
import { ParticipantsService } from "../../participants/services/participants.service";
import { ChangeDetectorRef, Component, inject } from "@angular/core";
import { WorkspaceViewModel } from "../../../core/layout/workspace.viewmodel";
import { CommonModule } from "@angular/common";
import { FormsModule, FormGroup, ReactiveFormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatCardModule } from "@angular/material/card";
import { MatIconModule } from "@angular/material/icon";
import { MatTooltipModule } from "@angular/material/tooltip";
import { MatProgressSpinnerModule } from "@angular/material/progress-spinner";
import { MatSlideToggleModule } from "@angular/material/slide-toggle";
import { attendanceGroups } from "../models/attendance-groups";
import { allocationTabs } from "../models/allocation-tabs";
import { MatTabsModule } from "@angular/material/tabs";
import { MatExpansionModule } from "@angular/material/expansion";
import { WhatsappIconComponent } from "../../../shared/components/whatsapp-icon.component";

@Component({
  selector: "app-team",
  standalone: true,
  imports: [PhoneNumberComponent, DialCodeComponent,
    InputMaskDirective,
    CommonModule,
    FormsModule, ReactiveFormsModule, MatFormFieldModule, MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    MatTooltipModule,
    MatExpansionModule,
    MatTabsModule,
    MatProgressSpinnerModule,
    MatSlideToggleModule,
    WhatsappIconComponent,
  ],
  host: { style: "display: contents" },
  styleUrls: ["../../../shared/styles/panel-actions.scss", "./team.component.scss"],
  templateUrl: "./team.component.html",
})
export class TeamComponent {
  constructor() {
    const dashboard = inject(DashboardService);
    fromEvent(document, "visibilitychange").pipe(
      startWith(null),
      switchMap(() => document.hidden ? EMPTY : merge(
        timer(0, 5_000),
        dashboard.attendanceChanges().pipe(filter(changed => changed)),
      ).pipe(
        concatMap(change => this.app.syncTeam(change === true)),
      )),
      takeUntilDestroyed(),
    ).subscribe();
  }

  readonly identity = new FormGroup(participantControls());
  readonly immediate: ErrorStateMatcher = { isErrorState: control => !!control?.invalid };
  savingParticipant = false;
  readonly app = inject(WorkspaceViewModel);
  private readonly operationsApi = inject(OperationsService);
  private readonly participantsApi = inject(ParticipantsService);
  private changeDetector = inject(ChangeDetectorRef);

  functionsForSpace(spaceId: string) {
    const space = this.assignableSpaces.find(
      (entry: any) => entry.id === spaceId,
    );
    if (!space) return [];
    return this.app.activeFunctions.filter(
      (fn: any) => fn.coordinatorFunction?.spaceType === space.type,
    );
  }

  spaceHasAdditionalTime(spaceId: string): boolean {
    const space = this.assignableSpaces.find(
      (entry: any) => entry.id === spaceId,
    );
    return (
      space?.type === "SALA" &&
      space.hasAdditionalTime === true
    );
  }

  onParticipantSpaceChanged() {
    this.app.editingParticipantAdditionalTime = false;
    this.app.editingParticipantAdditionalPayAmount = null;
    const compatibleFunctions = this.functionsForSpace(
      this.app.editingParticipantSpaceId,
    );
    if (
      !compatibleFunctions.some(
        (fn: any) => fn.id === this.app.editingParticipantFunctionId,
      )
    ) {
      const participant = this.app.selected.participations.find((p: any) => p.userId === this.app.editingParticipantId);
      this.app.editingParticipantFunctionId = compatibleFunctions.find(
        (fn: any) => fn.id === participant?.invitedFunctionId,
      )?.id || "";
    }
  }

  get sortedTeamFunctions() {
    return [...(this.app.selected?.functions || [])].sort((first: any, second: any) =>
      String(first?.name || "").localeCompare(
        String(second?.name || ""),
        "pt-BR",
        { sensitivity: "base" },
      ),
    );
  }

  get assignableSpaces() {
    return this.app.availableSpaces.filter(
      (space: any) => space.type !== "SALA_COORDENACAO",
    );
  }

  get availableFloors(): any[] {
    const floors = (this.app.selected?.venues || []).flatMap((venue: any) => [
      ...this.app.sortHierarchyByName(venue.floors).map((floor: any) => ({
        id: floor.id,
        venue: venue.name,
        building: "Sem prédio",
        floor: floor.name,
        name: `${venue.name} · Sem prédio · ${floor.name}`,
      })),
      ...this.app.sortedBuildings(venue).flatMap((building: any) =>
        this.app.sortedFloors(building).map((floor: any) => ({
          id: floor.id,
          venue: venue.name,
          building: building.name,
          floor: floor.name,
          name: `${venue.name} · ${building.name} · ${floor.name}`,
        })),
      ),
    ]);
    return [...new Map(floors.map((floor: any) => [floor.id, floor])).values()];
  }

  whatsappUrl(value: string | null | undefined): string | null {
    const internationalNumber = whatsappDigits(value);
    if (!internationalNumber) return null;
    return `https://api.whatsapp.com/send?phone=${internationalNumber}`;
  }

  participantAssignmentLabel(participant: any) {
    if (this.app.isAssistant(participant))
      return this.app.assistantFloorLabel(this.assistantFor(participant));
    const assignment = participant.assignments?.[0];
    if (!assignment) return "Sem ambiente associado";
    const spaceId = assignment.spaceId || assignment.space?.id;
    for (const venue of this.app.selected?.venues || [])
      for (const building of venue.buildings || [])
        for (const floor of building.floors || [])
          for (const space of this.app.floorSpaces(floor))
            if (space.id === spaceId)
              return `${venue.name} · ${building.name} · ${floor.name} · ${space.name}`;
    const space = assignment.space;
    return space?.floor
      ? `${space.floor.venue?.name || ""} · ${space.floor.building?.name || "Prédio A"} · ${space.floor.name} · ${space.name}`
      : space?.name || "Ambiente associado";
  }

  readonly allocationTabs = allocationTabs;
  readonly attendanceGroups = attendanceGroups;

  editParticipant(participant: any) {
    const assignment = participant.assignments?.[0];
    this.app.participantPanelExpanded[participant.userId] = true;
    this.app.editingParticipantId = participant.userId;
    this.identity.reset({
      name: participant.user?.name || "",
      email: participant.user?.email || "",
      cpf: this.app.cpfDigits(participant.user?.cpf || ""),
      phone: rawValue(participant.user?.phone || "", "PHONE"),
    });
    this.app.editingParticipantPixKey = participant.user?.pixKey || "";
    this.app.editingParticipantPixKeyType = participant.user?.pixKeyType || "";
    this.app.editingParticipantSpaceId = this.app.participantSpaceIdFor(participant);
    this.app.editingParticipantFunctionId =
      assignment?.functionId || assignment?.function?.id || "";
    const hasCompatibleFunction = this.functionsForSpace(
      this.app.editingParticipantSpaceId,
    ).some((fn: any) => fn.id === this.app.editingParticipantFunctionId);
    if (!hasCompatibleFunction) {
      this.app.editingParticipantFunctionId = "";
      this.app.editingParticipantAdditionalTime = false;
      this.app.editingParticipantAdditionalPayAmount = null;
    } else {
      this.app.editingParticipantAdditionalTime =
        assignment?.additionalTime === true &&
        this.spaceHasAdditionalTime(this.app.editingParticipantSpaceId);
      this.app.editingParticipantAdditionalPayAmount =
        this.app.editingParticipantAdditionalTime &&
        assignment?.additionalPayAmount !== null &&
        assignment?.additionalPayAmount !== undefined
          ? Number(assignment.additionalPayAmount)
          : null;
    }
    const assistant = this.assistantFor(participant);
    this.app.editingParticipantFloorIds = assistant?.allFloors
      ? []
      : assistant?.floorIds?.length
        ? [...assistant.floorIds]
        : assistant?.floor?.id
          ? [assistant.floor.id]
          : [];
    this.app.editingParticipantAllFloors = assistant?.allFloors === true;
    this.app.editingParticipantArrivalTime = assignment?.arrivalTime || "";
  }

  cancelEditParticipant() {
    this.app.editingParticipantId = null;
    this.identity.reset();
    this.app.editingParticipantPixKey = "";
    this.app.editingParticipantPixKeyType = "";
    this.app.editingParticipantSpaceId = "";
    this.app.editingParticipantFunctionId = "";
    this.app.editingParticipantAdditionalTime = false;
    this.app.editingParticipantAdditionalPayAmount = null;
    this.app.editingParticipantFloorIds = [];
    this.app.editingParticipantAllFloors = false;
    this.app.editingParticipantArrivalTime = "";
  }

  isAbsent(userId: string) {
    return this.app.selected?.participations?.some((p: any) => p.userId === userId && p.attendance === "FALTOU");
  }

  saveParticipant(participant: any) {
    if (!this.identity.valid || this.savingParticipant || this.app.editingParticipantId !== participant.userId) return;
    const data = this.identity.getRawValue();
    const absent = participant.attendance === "FALTOU";
    if (!absent &&
      this.app.isAssistant(participant) &&
      !this.app.editingParticipantAllFloors &&
      !this.app.editingParticipantFloorIds.length
    ) {
      this.app.showError(null, "Selecione um ou mais andares de atuação.");
      return;
    }
    if (!absent &&
      this.app.editingParticipantAdditionalTime &&
      (this.app.editingParticipantAdditionalPayAmount === null ||
        !Number.isFinite(Number(this.app.editingParticipantAdditionalPayAmount)) ||
        Number(this.app.editingParticipantAdditionalPayAmount) < 0)
    ) {
      this.app.showError(null, "Informe um valor válido para o adicional.");
      return;
    }
    this.savingParticipant = true;
    this.operationsApi.saveParticipant(this.app.selected.id, participant.userId, {
          ...data, name: data.name.trim(), email: data.email.trim(),
          pixKey: rawValue(this.app.editingParticipantPixKey.trim(), this.app.editingParticipantPixKeyType),
          pixKeyType: this.app.editingParticipantPixKeyType,
          ...(absent ? { spaceId: "", functionId: "" } : {
            spaceId: this.app.editingParticipantSpaceId,
            functionId: this.app.editingParticipantFunctionId,
            additionalTime: this.app.editingParticipantAdditionalTime,
            additionalPayAmount: this.app.editingParticipantAdditionalPayAmount,
            arrivalTime: this.app.editingParticipantArrivalTime || "",
            floorId: this.app.editingParticipantAllFloors
              ? ""
              : this.app.editingParticipantFloorIds[0] || "",
            floorIds: this.app.editingParticipantAllFloors
              ? []
              : this.app.editingParticipantFloorIds,
            allFloors: this.app.editingParticipantAllFloors,
          }),
        })
      .pipe(finalize(() => this.savingParticipant = false))
      .subscribe({
        next: (r) => {
          participant.user = r.user;
          participant.assignments = r.participation.assignments;
          this.cancelEditParticipant();
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Membro da equipe atualizado",
            `${r.user.name} e seus dados foram atualizados.`,
          );
        },
        error: (e) =>
          this.app.showError(e, "Não foi possível atualizar o membro da equipe."),
      });
  }

  async deleteParticipant(participant: any) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Remover membro da equipe?",
      text: `${participant.user?.name || "Membro da equipe"} será removido deste evento e suas alocações serão apagadas. O acesso de assistente a este evento será revogado. O histórico financeiro será preservado.`,
      showCancelButton: true,
      confirmButtonText: "Remover do evento",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!confirmation.isConfirmed) return;
    this.operationsApi.deleteParticipant(this.app.selected.id, participant.userId)
      .subscribe({
        next: () => {
          this.app.selected.participations = this.app.selected.participations.filter(
            (p: any) => p.userId !== participant.userId,
          );
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Membro da equipe removido",
            `${participant.user?.name || "Membro da equipe"} foi removido deste evento.`,
          );
        },
        error: (e) =>
          this.app.showError(e, "Não foi possível remover o membro da equipe."),
      });
  }

  async deleteParticipantData(participant: any) {
    const confirmation = await Swal.fire({ icon: "warning", title: "Excluir dados solicitados?", text: `${participant.user?.name || "Membro da equipe"} solicitou a exclusão dos dados pessoais. Eles serão removidos dos eventos sob sua coordenação.`, showCancelButton: true, confirmButtonText: "Excluir dados", cancelButtonText: "Cancelar", customClass: { confirmButton: "confirm-danger" } });
    if (!confirmation.isConfirmed) return;
    this.participantsApi.deleteParticipantData(participant.userId).subscribe({ next: () => { this.app.refreshSelectedEvent(); this.app.successAlert("Dados removidos", "Os dados foram removidos dos eventos sob sua coordenação."); }, error: (e) => this.app.showError(e, "Não foi possível processar o pedido de exclusão.") });
  }

  async addParticipant() {
    const unavailable = new Set(
      (this.app.selected.participations || [])
        .filter((entry: any) => entry.attendance === "FALTOU" || entry.assignments?.length)
        .map((entry: any) => entry.userId),
    );
    const roster = new Map(this.app.participantRoster.map((person) => [person.id, person]));
    for (const entry of this.app.selected.participations || []) {
      if (entry.user && !roster.has(entry.userId)) {
        roster.set(entry.userId, entry.user);
      }
    }
    const rosterOptions = [...roster.values()].filter(
      (participant) => !unavailable.has(participant.id),
    );
    if (!rosterOptions.length) {
      void Swal.fire({
        icon: "info",
        title: "Nenhum participante disponível",
        text: this.app.participantRoster.length
          ? "Não há participantes disponíveis para alocação neste evento."
          : "Cadastre uma pessoa em Participantes ou envie um convite em Avisos.",
        confirmButtonText: "Entendi",
      });
      return;
    }
    if (!this.assignableSpaces.length) {
      void Swal.fire({
        icon: "warning",
        title: "Nenhum ambiente disponível para alocação",
        text: "Cadastre um ambiente diferente de sala de coordenação antes de alocar participantes.",
        confirmButtonText: "Entendi",
      });
      return;
    }
    const options = rosterOptions
      .map(
        (participant) =>
          `<option value="${this.app.escapePopupHtml(participant.id)}">${this.app.escapePopupHtml(participant.name)} · ${this.app.escapePopupHtml(participant.email)}</option>`,
      )
      .join("");
    const spaces = this.assignableSpaces
      .map(
        (space: any) =>
          `<option value="${this.app.escapePopupHtml(space.id)}">${this.app.escapePopupHtml(`${space.venue} · ${space.building} · ${space.floor} · ${space.name} (${this.app.spaceTypeLabel(space.type)})`)}</option>`,
      )
      .join("");
    const result = await Swal.fire<Record<string, string>>({
      title: "Alocar participante no evento",
      html: `<div class="swal-form-fields">
        <label class="swal-form-label" for="roster-search">Buscar participante</label>
        <input id="roster-search" class="swal2-input" type="search" placeholder="Nome ou e-mail">
        <label class="swal-form-label" for="roster-participant">Participante</label>
        <select id="roster-participant" class="swal2-select"><option value="">Selecione</option>${options}</select>
        <label class="swal-form-label" for="roster-space">Unidade, prédio, andar e ambiente</label>
        <select id="roster-space" class="swal2-select"><option value="">Selecione o espaço</option>${spaces}</select>
        <label class="swal-form-label" for="roster-function">Função compatível com o ambiente</label>
        <select id="roster-function" class="swal2-select"><option value="">Selecione primeiro o ambiente</option></select>
      </div>`,
      customClass: {
        popup: "swal-form-popup",
        confirmButton: "save-action",
        cancelButton: "cancel-action",
      },
      showCancelButton: true,
      confirmButtonText: "Alocar",
      cancelButtonText: "Cancelar",
      focusConfirm: false,
      didOpen: () => {
        const search =
          document.querySelector<HTMLInputElement>("#roster-search");
        const select =
          document.querySelector<HTMLSelectElement>("#roster-participant");
        const spaceSelect =
          document.querySelector<HTMLSelectElement>("#roster-space");
        const functionSelect =
          document.querySelector<HTMLSelectElement>("#roster-function");
        const updateFunctions = () => {
          if (!functionSelect) return;
          const participant = this.app.selected.participations.find((p: any) => p.userId === select?.value);
          const currentValue = participant?.invitedFunctionId || functionSelect.value;
          const selectedSpace = this.assignableSpaces.find(
            (space: any) => space.id === spaceSelect?.value,
          );
          const compatibleFunctions = selectedSpace
            ? this.app.activeFunctions.filter(
                (fn: any) =>
                  fn.coordinatorFunction?.spaceType === selectedSpace.type,
              )
            : [];
          functionSelect.innerHTML = `<option value="">${selectedSpace ? "Selecione a função" : "Selecione primeiro o ambiente"}</option>${compatibleFunctions
            .map(
              (fn: any) =>
                `<option value="${this.app.escapePopupHtml(fn.id)}">${this.app.escapePopupHtml(fn.name)}</option>`,
            )
            .join("")}`;
          if (
            compatibleFunctions.some((fn: any) => fn.id === currentValue)
          )
            functionSelect.value = currentValue;
          else if (selectedSpace && !compatibleFunctions.length)
            functionSelect.innerHTML =
              '<option value="">Nenhuma função compatível neste evento</option>';
        };
        select?.addEventListener("change", () => {
          if (functionSelect) functionSelect.value = "";
          updateFunctions();
        });
        spaceSelect?.addEventListener("change", updateFunctions);
        updateFunctions();
        search?.focus();
        search?.addEventListener("input", () => {
          const query = search.value.trim().toLocaleLowerCase("pt-BR");
          Array.from(select?.options || []).forEach((option, index) => {
            if (index > 0)
              option.hidden = !option.text
                .toLocaleLowerCase("pt-BR")
                .includes(query);
          });
        });
      },
      preConfirm: () => {
        const participantId = document.querySelector<HTMLSelectElement>(
          "#roster-participant",
        )?.value;
        const spaceId =
          document.querySelector<HTMLSelectElement>("#roster-space")?.value;
        const functionId =
          document.querySelector<HTMLSelectElement>("#roster-function")?.value;
        if (!participantId || !spaceId || !functionId) {
          Swal.showValidationMessage(
            "Selecione o participante, o ambiente e uma função compatível.",
          );
          return false;
        }
        return {
          userId: participantId,
          spaceId,
          functionId,
        };
      },
    });
    if (!result.isConfirmed || !result.value) return;
    this.operationsApi.addParticipant(this.app.selected.id, {
          ...result.value,
          functionId: result.value.functionId || undefined,
        })
      .subscribe({
        next: (response) => {
          const row = { ...response.participation, user: response.user };
          this.app.selected.participations = [
            ...(this.app.selected.participations || []).filter(
              (entry: any) => entry.userId !== response.user.id,
            ),
            row,
          ];
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Participante alocado",
            `${response.user.name} foi alocado neste evento.`,
          );
        },
        error: (e) => {
          if (e.status === 409)
            void Swal.fire({
              icon: "warning",
              title: "Conflito de horário",
              text:
                e.error?.message ||
                "Este participante já está alocado em outro evento no mesmo horário.",
              confirmButtonText: "Entendi",
            });
          else
            this.app.showError(e, "Não foi possível alocar o participante no evento.");
        },
      });
  }

  async selectCoordinatorRoom() {
    const rooms = this.app.coordinatorRoomSpaces;
    if (!rooms.length) {
      this.app.showError(
        null,
        "Cadastre uma sala de coordenação antes de definir o local do coordenador.",
      );
      return;
    }
    const eventId = this.app.selected.id;
    const values = await this.app.formPopup(
      "Definir sala do coordenador",
      [
        {
          name: "spaceId",
          label: "Sala de coordenação",
          type: "select",
          required: true,
          value: this.app.selected.coordinatorSpaceId || "",
          options: rooms.map((space: any) => ({
            value: space.id,
            label: `${space.venue} · ${space.building} · ${space.floor} · ${space.name}`,
          })),
        },
      ],
    );
    if (!values) return;
    this.operationsApi.selectCoordinatorRoom(eventId, { spaceId: values.spaceId })
      .subscribe({
        next: (result) => {
          if (this.app.selected?.id === eventId) {
            this.app.selected.coordinatorSpaceId = result.coordinatorSpaceId;
            this.app.refreshSelectedEvent();
          } else this.app.load();
          this.app.successAlert(
            "Sala de coordenação definida",
            "A sala de coordenação foi definida para o responsável pelo evento.",
          );
        },
        error: (e) =>
          this.app.showError(e, "Não foi possível definir a sala do coordenador."),
      });
  }

  addFunction() {
    if (!this.app.selected) return;
    this.operationsApi.addFunction(this.app.selected.id)
      .subscribe({
        next: (catalog) => {
          const available = catalog.filter(
            (jobFunction) =>
            !(this.app.selected?.functions || []).some(
                (eventFunction: any) =>
                  eventFunction.coordinatorFunctionId === jobFunction.id,
              ),
          );
          if (!available.length) {
            void Swal.fire({
              icon: "info",
              title: "Nenhuma função disponível",
              text: "Cadastre outra função no catálogo geral ou verifique as funções deste evento.",
              confirmButtonText: "OK",
            });
            return;
          }
          void this.promptAddEventFunction(available);
        },
        error: (e) =>
          this.app.showError(e, "Não foi possível carregar o catálogo de funções."),
      });
  }

  private async promptAddEventFunction(catalog: any[]) {
    const inputOptions = Object.fromEntries(
      catalog.map((jobFunction) => [
        jobFunction.id,
        `${jobFunction.name} — ${this.app.spaceTypeLabel(jobFunction.spaceType)}`,
      ]),
    );
    const result = await Swal.fire({
      title: "Adicionar função ao evento",
      input: "select",
      inputOptions,
      inputPlaceholder: "Selecione uma função do catálogo",
      html: '<div class="swal-form-fields"><label class="swal-form-label" for="event-function-pay">Valor base no evento (R$)</label><input id="event-function-pay" class="swal2-input" type="number" min="0" step="0.01" placeholder="Opcional"></div>',
      customClass: { popup: "swal-form-popup" },
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: "Adicionar",
      cancelButtonText: "Cancelar",
      inputValidator: (value) =>
        value ? undefined : "Selecione uma função do catálogo.",
      didOpen: () => {
        const input = document.getElementById("event-function-pay") as HTMLInputElement;
        bindPopupMask(input, () => "MONEY");
      },
      preConfirm: (coordinatorFunctionId) => {
        const rawPay = rawValue(String(
          (document.getElementById("event-function-pay") as HTMLInputElement)
            ?.value || "",
        ).trim(), "MONEY");
        if (
          rawPay !== "" &&
          (!Number.isFinite(Number(rawPay)) || Number(rawPay) < 0)
        ) {
          Swal.showValidationMessage("O valor deve ser zero ou maior.");
          return false;
        }
        return {
          coordinatorFunctionId: String(coordinatorFunctionId),
          payAmount: rawPay === "" ? undefined : Number(rawPay),
        };
      },
    });
    if (!result.isConfirmed || !result.value || !this.app.selected) return;
    this.operationsApi.promptAddEventFunction(this.app.selected.id, result.value)
      .subscribe({
        next: (fn) => {
          this.app.selected.functions = [...(this.app.selected.functions || []), fn];
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Função adicionada ao evento",
            `${fn.name} e seu valor base foram configurados para este evento.`,
          );
        },
        error: (e) =>
          this.app.showError(e, "Não foi possível adicionar a função ao evento."),
      });
  }

  editFunction(fn: any) {
    this.app.editingFunctionId = fn.id;
    this.app.editingFunctionPay =
      fn.payAmount === null || fn.payAmount === undefined
        ? null
        : Number(fn.payAmount);
  }

  cancelEditFunction() {
    this.app.editingFunctionId = null;
    this.app.editingFunctionPay = null;
  }

  private showSavedFunction(updatedFunction: any) {
    if (this.app.selected) {
      this.app.selected.functions = (this.app.selected.functions || []).map(
        (current: any) =>
          current.id === updatedFunction.id ? { ...updatedFunction } : current,
      );
    }
    this.cancelEditFunction();
    this.changeDetector.detectChanges();
    this.app.load();
  }

  saveFunction(fn: any) {
    const payAmount =
      this.app.editingFunctionPay === null || this.app.editingFunctionPay === undefined
        ? null
        : Number(this.app.editingFunctionPay);
    if (payAmount !== null && (!Number.isFinite(payAmount) || payAmount < 0)) {
      this.app.showError(null, "O valor do pagamento deve ser zero ou maior.");
      return;
    }
    this.operationsApi.saveFunction(this.app.selected.id, fn.id, { payAmount })
      .subscribe({
        next: (r) => {
          this.showSavedFunction(r);
          this.app.successAlert(
            "Valor atualizado",
            `O valor base de ${r.name} neste evento foi salvo.`,
          );
        },
        error: (e) => this.app.showError(e, "Não foi possível atualizar a função."),
      });
  }

  async deleteEventFunction(fn: any) {
    const eventId = this.app.selected?.id;
    if (!eventId) return;
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Excluir função deste evento?",
      text: `${fn.name} será removida somente deste evento. As alocações vinculadas também serão excluídas; o cadastro permanente e os demais eventos não serão alterados.`,
      showCancelButton: true,
      confirmButtonText: "Excluir do evento",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!confirmation.isConfirmed) return;
    this.operationsApi.deleteEventFunction(eventId, fn.id)
      .subscribe({
        next: (r) => {
          if (this.app.selected?.id === eventId)
            this.app.selected.functions = (this.app.selected.functions || []).filter(
              (entry: any) => entry.id !== r.id,
            );
          this.app.load();
          this.app.successAlert(
            "Função excluída do evento",
            r.removedAssignments
              ? `${fn.name} e ${r.removedAssignments} alocação(ões) vinculada(s) foram removidas.`
              : `${fn.name} foi removida somente deste evento.`,
          );
        },
        error: (e) =>
          this.app.showError(e, "Não foi possível excluir a função do evento."),
      });
  }

  assistantFor(participant: any) {
    return (this.app.selected?.assistants || []).find(
      (assistant: any) => assistant.userId === participant.userId,
    );
  }

  private async promptAssistantFloors(
    title: string,
    selectedFloorIds: string[] = [],
    allFloors = false,
  ): Promise<{ floorIds: string[]; allFloors: boolean } | null> {
    if (!this.availableFloors.length) {
      this.app.showError(
        null,
        "Cadastre um andar antes de definir a alocação do assistente.",
      );
      return null;
    }
    const floorOptions = this.availableFloors
      .map(
        (floor: any) =>
          `<label class="assistant-floor-option"><input class="assistant-floor-choice" type="checkbox" value="${this.app.escapePopupHtml(floor.id)}" ${selectedFloorIds.includes(floor.id) ? "checked" : ""}><span>${this.app.escapePopupHtml(floor.name)}</span></label>`,
      )
      .join("");
    const result = await Swal.fire<{
      floorIds: string[];
      allFloors: boolean;
    }>({
      title,
      html: `<div class="assistant-floor-picker"><label class="assistant-floor-option"><input id="assistant-all-floors" type="checkbox" ${allFloors ? "checked" : ""}><span>Todos os andares</span></label>${floorOptions}</div>`,
      customClass: {
        popup: "swal-form-popup",
        confirmButton: "save-action",
        cancelButton: "cancel-action",
      },
      showCancelButton: true,
      confirmButtonText: "Salvar",
      cancelButtonText: "Cancelar",
      focusConfirm: false,
      preConfirm: () => {
        const popup = Swal.getPopup();
        const selectAll =
          popup?.querySelector<HTMLInputElement>("#assistant-all-floors")
            ?.checked === true;
        const floorIds = Array.from(
          popup?.querySelectorAll<HTMLInputElement>(
            ".assistant-floor-choice:checked",
          ) || [],
        ).map((input) => input.value);
        if (!selectAll && !floorIds.length) {
          Swal.showValidationMessage(
            "Selecione um ou mais andares ou todos os andares.",
          );
          return false;
        }
        return { floorIds: selectAll ? [] : floorIds, allFloors: selectAll };
      },
    });
    return result.isConfirmed ? result.value || null : null;
  }

  toggleEditingParticipantFloor(floorId: string, event: Event) {
    const checked = (event.target as HTMLInputElement).checked;
    this.app.editingParticipantFloorIds = checked
      ? [...new Set([...this.app.editingParticipantFloorIds, floorId])]
      : this.app.editingParticipantFloorIds.filter((id) => id !== floorId);
  }

  async toggleAssistant(p: any, editing = false) {
    const eventId = this.app.selected.id;
    const wasAssistant = !editing && this.app.isAssistant(p);
    let functionId: string | null = null;
    let floorSelection: { floorIds: string[]; allFloors: boolean } | null =
      null;
    if (!wasAssistant) {
      const jobs = this.sortedTeamFunctions.filter(job => job.active && job.coordinatorFunction?.spaceType === "ANDAR");
      if (jobs.length) {
        const choice = await Swal.fire({
          title: "Função remunerada do assistente", input: "select",
          inputOptions: Object.fromEntries(jobs.map(job => [job.id, job.name])),
          inputValue: editing ? p.function?.id : undefined,
          inputPlaceholder: "Selecione uma função de andar",
          inputValidator: value => value ? null : "Selecione uma função.",
          showCancelButton: true, confirmButtonText: "Continuar", cancelButtonText: "Cancelar",
        });
        if (!choice.isConfirmed) return;
        functionId = choice.value;
      } else {
        const choice = await Swal.fire({
          title: "Designar sem remuneração definida?",
          text: "Não há função de andar ativa. A remuneração anterior não será usada.",
          showCancelButton: true, confirmButtonText: "Continuar", cancelButtonText: "Cancelar",
        });
        if (!choice.isConfirmed) return;
      }
      floorSelection = editing && (p.allFloors || p.floorIds?.length || p.floorId)
        ? { allFloors: p.allFloors, floorIds: p.floorIds?.length ? p.floorIds : p.floorId ? [p.floorId] : [] }
        : await this.promptAssistantFloors(`Definir alocação para ${p.user?.name || "assistente"}`);
      if (!floorSelection) return;
    }
    if (this.app.selected?.id !== eventId) return;
    const req = wasAssistant
      ? this.operationsApi.removeAssistant(this.app.selected.id, p.userId)
      : this.operationsApi.addAssistant(this.app.selected.id, { userId: p.userId, functionId, ...floorSelection });
    req.subscribe({
      next: () => {
        this.app.refreshSelectedEvent();
        this.app.successAlert(
          wasAssistant ? "Assistente removido" : "Assistente designado",
          `${p.user?.name || "Membro da equipe"} foi atualizado.`,
        );
      },
      error: (e) =>
        this.app.showError(e, "Não foi possível atualizar a designação."),
    });
  }

  editAssistantFloor(assistant: any) {
    const participant = this.app.selected?.participations?.find(
      (entry: any) => entry.userId === assistant?.userId,
    );
    if (!participant) {
      this.app.showError(null, "Não foi possível localizar o assistente neste evento.");
      return;
    }
    this.editParticipant(participant);
  }

  async selectAssistantFloor(assistant: any) {
    const eventId = this.app.selected.id;
    const floorSelection = await this.promptAssistantFloors(
      `Definir alocação para ${assistant.user?.name || "assistente"}`,
      assistant.floorIds?.length
        ? assistant.floorIds
        : assistant.floor?.id
          ? [assistant.floor.id]
          : [],
      assistant.allFloors === true,
    );
    if (!floorSelection) return;
    this.operationsApi.selectAssistantFloor(eventId, assistant.userId, floorSelection)
      .subscribe({
        next: () => {
          if (this.app.selected?.id === eventId) this.app.refreshSelectedEvent();
          else this.app.load();
          this.app.successAlert(
            "Alocação atualizada",
            `A alocação de ${assistant.user?.name || "assistente"} foi atualizada.`,
          );
        },
        error: (e) =>
          this.app.showError(e, "Não foi possível atualizar o andar do assistente."),
      });
  }

  addAssignment(p: any) {
    if (this.app.isAssistant(p)) {
      this.app.showError(null, "Assistente da coordenação atua somente na unidade e no andar, sem alocação em ambiente.");
      return;
    }
    this.editParticipant(p);
  }

  unassignParticipantOnPointerDown(event: PointerEvent, participant: any) {
    if (!event.isPrimary || event.button !== 0) return;
    event.stopPropagation();
    this.unassignParticipant(participant);
  }

  unassignParticipantOnClick(event: MouseEvent, participant: any) {
    event.stopPropagation();
    if (event.detail === 0) this.unassignParticipant(participant);
  }

  unassignParticipant(participant: any) {
    const userId = String(participant?.userId || participant?.user?.id || "");
    if (!this.app.selected?.id || !userId) {
      this.app.showError(null, "Não foi possível identificar o membro da equipe desta alocação.");
      return;
    }
    if (this.app.unassigningAssignmentId) return;
    this.app.unassigningAssignmentId = userId;
    const previousAssignments = participant.assignments || [];
    participant.assignments = [];
    const eventId = this.app.selected.id;
    this.operationsApi.removeParticipantAssignment(eventId, userId)
      .subscribe({
        next: () => {
          this.app.unassigningAssignmentId = null;
          this.app.refreshSelectedEvent();
          void Swal.fire({
            toast: true,
            position: "top-end",
            icon: "success",
            title: `${participant.user?.name || participant.name || "Membro da equipe"} desalocado`,
            showConfirmButton: false,
            timer: 2200,
            timerProgressBar: true,
          });
        },
        error: (e) => {
          this.app.unassigningAssignmentId = null;
          participant.assignments = previousAssignments;
          this.app.refreshSelectedEvent();
          this.app.showError(e, "Não foi possível remover a alocação.");
        },
      });
  }

  exportTeamSignatureList() {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      this.app.showError(
        null,
        "Não foi possível abrir a lista. Permita pop-ups para este site e tente novamente.",
      );
      return;
    }

    const event = this.app.selected || {};
    const dateValue = event.date ? new Date(event.date) : null;
    const eventDate =
      dateValue && !Number.isNaN(dateValue.getTime())
        ? dateValue.toLocaleDateString("pt-BR", { timeZone: "UTC" })
        : "Não informada";
    const venues = Array.isArray(event.venues)
      ? event.venues
          .map((venue: any) =>
            [venue.name, venue.address].filter(Boolean).join(" — "),
          )
          .filter(Boolean)
          .join(", ")
      : "";
    const participants = [...(event.participations || [])].sort(
      (first, second) =>
        String(first.user?.name || "").localeCompare(
          String(second.user?.name || ""),
          "pt-BR",
        ),
    );
    const rows = participants
      .map(
        (participant) => `<tr>
          <td>${this.app.escapePopupHtml(participant.user?.name || "Membro da equipe")}</td>
          <td>${this.app.escapePopupHtml(this.app.formatBrazilianCpf(participant.user?.cpf) || "Não informado")}</td>
          <td class="signature"></td>
        </tr>`,
      )
      .join("");
    const eventName = this.app.escapePopupHtml(event.name || "Evento");
    const html = `<!doctype html>
      <html lang="pt-BR">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Lista de assinatura - ${eventName}</title>
          <style>
            @page { size: A4 landscape; margin: 14mm; }
            * { box-sizing: border-box; }
            body { color: #172b4d; font: 12px Arial, sans-serif; margin: 0; }
            h1 { font-size: 20px; margin: 0 0 5px; }
            .subtitle { color: #526179; font-size: 13px; margin: 0 0 18px; }
            .event-details { border: 1px solid #cbd5e1; display: grid; gap: 7px 18px; grid-template-columns: 1fr 1fr; margin-bottom: 20px; padding: 12px; }
            .event-details p { margin: 0; overflow-wrap: anywhere; }
            table { border-collapse: collapse; table-layout: fixed; width: 100%; }
            thead { display: table-header-group; }
            tr { break-inside: avoid; page-break-inside: avoid; }
            th, td { border: 1px solid #94a3b8; padding: 8px; text-align: left; }
            th { background: #eef2f7; font-size: 11px; text-transform: uppercase; }
            th:nth-child(1) { width: 34%; }
            th:nth-child(2) { width: 25%; }
            th:nth-child(3) { width: 41%; }
            td { height: 23mm; }
            td.signature { vertical-align: bottom; }
            td.signature::after { border-bottom: 1px solid #64748b; content: ""; display: block; margin: 0 6px 4px; }
            @media screen { body { margin: 20px auto; max-width: 269mm; } }
          </style>
        </head>
        <body>
          <h1>Lista de assinatura da equipe</h1>
          <p class="subtitle">${eventName}</p>
          <section class="event-details">
            <p><strong>Banca:</strong> ${this.app.escapePopupHtml(event.organizer || "Não informada")}</p>
            <p><strong>Data:</strong> ${this.app.escapePopupHtml(eventDate)}</p>
            <p><strong>Local:</strong> ${this.app.escapePopupHtml(venues || "Não informado")}</p>
            <p><strong>Coordenação:</strong> ${this.app.escapePopupHtml(this.app.user?.name || "Não informada")}</p>
          </section>
          <table>
            <thead><tr><th>Nome</th><th>CPF</th><th>Assinatura</th></tr></thead>
            <tbody>${rows || `<tr><td colspan="3">Nenhum membro cadastrado neste evento.</td></tr>`}</tbody>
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

  private changeAttendance(participant: any, attendance: "PRESENTE" | "FALTOU") {
    const event = this.app.selected;
    this.operationsApi.changeAttendance(event.id, { userId: participant.userId, attendance })
      .subscribe({
        next: (r) => {
          if (this.app.selected !== event) return;
          participant.attendance = r.attendance;
          if (r.attendance === "FALTOU") {
            participant.assignments = [];
            if (this.app.editingParticipantId === participant.userId) this.cancelEditParticipant();
          }
          this.app.refreshSelectedEvent();
          this.app.successAlert(
            "Presença atualizada",
            "O status foi salvo para este evento.",
          );
        },
        error: (e) =>
          this.app.showError(e, "Não foi possível atualizar a presença."),
      });
  }

  async toggleAttendance(participant: any) {
    if (participant.attendance === "FALTOU") {
      this.changeAttendance(participant, "PRESENTE");
      return;
    }
    const eventId = this.app.selected.id;
    const result = await Swal.fire({
      title: "Confirmar ausência?",
      text: `Marcar ${participant.user?.name || "este membro"} como ausente em ${this.app.selected.name}? A alocação neste evento será removida.`,
      showCancelButton: true,
      confirmButtonText: "Confirmar ausência",
      cancelButtonText: "Cancelar",
      focusCancel: true,
    });
    if (result.isConfirmed && this.app.selected?.id === eventId)
      this.changeAttendance(participant, "FALTOU");
  }
}
