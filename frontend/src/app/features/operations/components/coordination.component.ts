import { DatePipe, NgTemplateOutlet } from "@angular/common";
import { Component, computed, inject, input, output, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatExpansionModule } from "@angular/material/expansion";
import { MatIconModule } from "@angular/material/icon";
import { MatSlideToggleModule } from "@angular/material/slide-toggle";
import { MatTooltipModule } from "@angular/material/tooltip";
import { finalize, Observable } from "rxjs";
import Swal from "sweetalert2";
import { WorkspaceViewModel } from "../../../core/layout/workspace.viewmodel";
import { CoordinationDay, CoordinationItem, CoordinationPhase, coordinationPlan, dayPrefix, executionPlan, phaseGroups, StepAction, stepActions, stepSettings, StepSettings } from "../models/coordination";
import { OperationsService } from "../services/operations.service";
import { RoomCountsComponent } from "./room-counts.component";

@Component({
  selector: "app-coordination",
  standalone: true,
  imports: [RoomCountsComponent, DatePipe, NgTemplateOutlet, MatExpansionModule, MatIconModule,
    MatButtonModule, MatSlideToggleModule, MatTooltipModule],
  templateUrl: "./coordination.component.html",
  styleUrl: "./coordination.component.scss",
})
export class CoordinationComponent {
  readonly app = inject(WorkspaceViewModel);
  private readonly api = inject(OperationsService);
  readonly eventId = input.required<string>();
  readonly phases = input.required<CoordinationPhase[]>();
  readonly items = input.required<CoordinationItem[]>();
  readonly date = input<string | null>();
  readonly schedule = input<(CoordinationDay & { additionalDays?: CoordinationDay[] }) | null>();
  readonly mailbagsEnabled = input(true);

  actionAvailable(action: string) {
    return this.mailbagsEnabled() || !["mailbags", "receipt", "dispatch"].includes(action);
  }

  readonly selectedDay = signal(0);
  readonly days = computed(() => [
    { ...this.schedule(), date: this.date() || undefined }, ...(this.schedule()?.additionalDays ?? []),
  ]);
  readonly runAction = output<StepAction>();
  get canSendNotices() {
    return this.app.user?.role === "COORDENADOR" && this.app.selected?.coordinatorId === this.app.user.id;
  }

  actionDetails(action: StepAction) {
    return stepActions[action];
  }
  readonly templates = computed(() => this.days().map((day, index) => coordinationPlan(day, index, this.phases(), this.mailbagsEnabled())));
  readonly template = computed(() => this.templates()[this.selectedDay()] ?? this.templates()[0]);
  readonly previewPlan = computed(() => {
    const index = this.days()[this.selectedDay()] ? this.selectedDay() : 0;
    return coordinationPlan(this.days()[index], index, [], this.mailbagsEnabled());
  });
  readonly plan = computed(() => executionPlan(this.template(), this.items()));
  readonly steps = computed(() => this.plan().flatMap(group => group.phases.flatMap(phase => phase.steps)));
  readonly missing = computed(() => {
    const keys = new Set(this.items().map(item => item.key));
    return this.template().flatMap(group => group.phases.flatMap(phase => phase.steps))
      .filter(step => !keys.has(step.key));
  });
  // Preserva acesso a passos de datas ou turnos retirados do quadro de horários.
  readonly unscheduled = computed(() => {
    const prefixes = this.templates().flatMap(day => day.flatMap(group => group.phases.map(phase => phase.prefix)));
    return this.items().filter(item => !prefixes.some(prefix => item.key.startsWith(prefix)));
  });
  saving = false;

  checked(steps: CoordinationItem[]) {
    return steps.filter(step => step.checked).length;
  }

  private save<T>(request: Observable<T>, done: (result: T) => void) {
    if (this.saving) return;
    const id = this.eventId();
    this.saving = true;
    request.pipe(finalize(() => this.saving = false)).subscribe({
      next: result => {
        if (this.app.selected?.id === id) done(result);
      },
      error: error => this.app.showError(error, "Não foi possível atualizar o roteiro."),
    });
  }

  async phaseForm(phase?: CoordinationPhase) {
    const id = this.eventId();
    const index = this.days()[this.selectedDay()] ? this.selectedDay() : 0;
    const day = dayPrefix(this.days()[index], index);
    const values = await this.app.formPopup(phase ? "Editar etapa" : "Adicionar etapa", [
      { name: "title", clearable: true, label: "Nome da etapa", value: phase?.title, maxlength: 150, required: true },
      { name: "group", label: "Grupo", type: "select", required: true, value: phase?.group,
        options: phaseGroups.map(label => ({ value: label, label })) },
      { name: "time", clearable: true, label: "Horário ou momento", placeholder: "Ex.: 07:30 ou após a prova",
        value: phase?.time, maxlength: 80, required: true },
      { name: "position", label: "Ordem no grupo", type: "number", min: 1, step: 1,
        value: phase?.position ?? 1, required: true },
    ]);
    if (!values || this.app.selected?.id !== id) return;
    const position = Number(values.position);
    if (!Number.isInteger(position) || position > 9999 || position < 1) {
      this.app.showError(null, "Informe uma ordem inteira de 1 a 9999.");
      return;
    }
    const suffix = Array.from(crypto.getRandomValues(new Uint8Array(8)), n => n.toString(16).padStart(2, "0")).join("");
    const prefix = phase?.prefix ?? day + (values.group === "Tarde" ? "pm" : "am") + "-x" + suffix + "-";
    this.save(this.api.saveCoordinationPhase(id, {
      prefix, position, title: values.title, group: values.group, time: values.time,
    }), saved => {
      this.app.selected.coordinationPhases = [...this.phases().filter(p => p.prefix !== prefix), saved];
      this.app.successAlert(phase ? "Etapa atualizada" : "Etapa adicionada", saved.title);
    });
  }

  async removePhase(phase: CoordinationPhase & { steps: CoordinationItem[] }) {
    const id = this.eventId();
    const count = phase.steps.length;
    const result = await Swal.fire({
      title: "Excluir etapa?",
      text: count
        ? `A etapa “${phase.title}” e todos os seus passos serão excluídos. Total de passos: ${count}. Concluídos: ${this.checked(phase.steps)}.`
        : `A etapa “${phase.title}” será excluída.`,
      icon: "warning", showCancelButton: true, confirmButtonText: count ? "Excluir etapa e passos" : "Excluir etapa",
      cancelButtonText: "Cancelar", customClass: { confirmButton: "confirm-danger" },
    });
    if (!result.isConfirmed || this.app.selected?.id !== id) return;
    this.save(this.api.deleteCoordinationPhase(id, phase.prefix, count), () => {
      this.app.selected.coordinationPhases = this.phases().filter(p => p.prefix !== phase.prefix);
      this.app.selected.coordinationSteps = this.items().filter(step => !step.key.startsWith(phase.prefix));
      this.app.successAlert("Etapa excluída", phase.title);
    });
  }

  private stepFields(item?: CoordinationItem) {
    const hiddenWhen = { field: "action", value: "none" };
    return [
      { name: "description", clearable: true, label: "Passo a executar", value: item?.description, maxlength: 500, required: true },
      {
        name: "action", label: "Ação vinculada (opcional)", type: "select", value: item?.action ?? "none",
        options: Object.entries(stepActions)
          .filter(([value]) => this.actionAvailable(value) || item?.action === value)
          .filter(([value]) => value !== "notices" || this.canSendNotices || item?.action === "notices")
          .map(([value, action]) => ({ value, label: action.label, hint: action.rule && "Conclusão automática: " + action.rule })),
      },
      { name: "showResult", label: "Exibir resultado no roteiro", type: "select", hiddenWhen,
        value: item?.showResult ? "yes" : "no",
        options: [{ value: "no", label: "Não" }, { value: "yes", label: "Sim" }] },
      { name: "completion", label: "Conclusão do passo", type: "select", hiddenWhen,
        value: item?.automatic ? "automatic" : "manual",
        options: [{ value: "manual", label: "Manual" }, { value: "automatic", label: "Automática" }] },
    ];
  }

  async add(prefix: string) {
    const id = this.eventId();
    const options = this.template().flatMap(group => group.phases.map(phase => ({
      value: phase.prefix, label: `${group.name} · ${phase.time} · ${phase.title}`,
    })));
    const values = await this.app.formPopup("Adicionar passo", [
      { name: "phase", label: "Etapa", type: "select", placeholder: "Selecione a etapa", options, value: prefix, required: true },
      ...this.stepFields(),
    ]);
    if (!values || this.app.selected?.id !== id) return;
    const key = values.phase + "custom-" + crypto.getRandomValues(new Uint32Array(3)).join("-");
    this.insert([{ key, ...stepSettings(values) }]);
  }

  private insert(steps: ({ key: string; description: string } & Partial<StepSettings>)[]) {
    this.save(this.api.addCoordinationSteps(this.eventId(), steps), ({ count }) => {
      this.app.refreshSelectedEvent();
      this.app.successAlert("Roteiro atualizado", count === 1 ? "Passo adicionado." : `Passos adicionados: ${count}.`);
    });
  }

  async apply() {
    const id = this.eventId();
    const steps = this.missing();
    if (!steps.length || this.saving) return;
    const result = await Swal.fire({
      title: "Usar o modelo Padrão?",
      text: `Adicionar ${steps.length} passos ao roteiro do dia selecionado? Os passos existentes serão mantidos e os excluídos do modelo serão restaurados.`,
      confirmButtonText: "Adicionar ao roteiro",
      showCancelButton: true,
      cancelButtonText: "Cancelar",
    });
    if (result.isConfirmed && this.app.selected?.id === id) this.insert(steps);
  }

  async edit(item: CoordinationItem) {
    const id = this.eventId();
    const values = await this.app.formPopup("Editar passo", this.stepFields(item));
    if (!values || this.app.selected?.id !== id) return;
    this.save(this.api.editCoordinationStep(id, item.id, stepSettings(values)), () => {
      this.app.refreshSelectedEvent();
      this.app.successAlert("Passo atualizado", "As alterações foram salvas.");
    });
  }

  async remove(item: CoordinationItem) {
    const id = this.eventId();
    const result = await Swal.fire({
      title: "Excluir passo?", text: item.description, icon: "warning",
      showCancelButton: true, confirmButtonText: "Excluir passo", cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!result.isConfirmed || this.app.selected?.id !== id) return;
    this.save(this.api.deleteCoordinationStep(id, item.id), () => {
      this.app.selected.coordinationSteps = this.items().filter(step => step.id !== item.id);
      this.app.successAlert("Passo excluído", "O passo foi removido do roteiro.");
    });
  }

  toggle(item: CoordinationItem) {
    if (item.automatic) return;
    this.save(this.api.toggleCoordinationStep(this.eventId(), item.id), result => item.checked = result.checked);
  }
}
