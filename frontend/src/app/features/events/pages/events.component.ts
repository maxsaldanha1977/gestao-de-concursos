import { DialCodeComponent } from "../../../shared/components/dial-code.component";
import { InputMaskDirective, DateMaskDirective } from "../../../shared/input-mask.directive";
import { BrazilianDateAdapter } from "../../../core/services/brazilian-date-adapter";
import { finalize, firstValueFrom } from "rxjs";
import Swal from "sweetalert2";
import { BoardAccount, BoardMember } from "../../board-report/models/board-report.model";
import { EventsService } from "../services/events.service";
import { BoardReportService } from "../../board-report/services/board-report.service";
import { Component, inject } from "@angular/core";
import { WorkspaceViewModel } from "../../../core/layout/workspace.viewmodel";
import { MatAutocompleteModule } from "@angular/material/autocomplete";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { MatTooltipModule } from "@angular/material/tooltip";
import { MatDatepickerModule } from "@angular/material/datepicker";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { MatSlideToggleModule } from "@angular/material/slide-toggle";
import { MatExpansionModule } from "@angular/material/expansion";

@Component({
  selector: "app-events",
  standalone: true,
  imports: [
    DialCodeComponent,
    InputMaskDirective,
    DateMaskDirective,
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatDatepickerModule,
    MatExpansionModule,
    MatFormFieldModule,
    MatInputModule,
    MatAutocompleteModule,
    MatSlideToggleModule,
  ],
  styleUrl: "./events.component.scss",
  templateUrl: "./events.component.html",
})
export class EventsComponent {
  readonly app = inject(WorkspaceViewModel);
  private readonly eventsApi = inject(EventsService);
  private readonly boardReportApi = inject(BoardReportService);

  loadOrganizers() {
    this.app.organizerNames = [];
    this.app.organizerLoadFailed = false;
    const token = this.app.token;
    this.eventsApi.loadOrganizers().subscribe({
      next: names => {
        if (this.app.token === token) this.app.organizerNames = names;
      },
      error: () => this.app.organizerLoadFailed = true,
    });
  }

  get matchingOrganizers() {
    const normalize = (value: string) =>
      value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const query = normalize(this.app.organizer.trim());
    return this.app.organizerNames.filter(name => normalize(name).includes(query));
  }

  get examScheduleDrafts() {
    return [{ date: this.app.date, schedule: this.app.scheduleDetails }, ...this.app.additionalExamDays];
  }

  addExamDay() {
    this.app.additionalExamDays.push({ date: null, schedule: this.app.normalizeEventScheduleDetails() });
  }

  removeExamDay(index: number) {
    if (index > 0) {
      this.app.additionalExamDays.splice(index - 1, 1);
      return;
    }
    const first = this.app.additionalExamDays.shift();
    if (!first) return;
    this.app.date = first.date;
    this.app.scheduleDetails = { ...first.schedule, description: this.app.scheduleDetails.description };
  }

  eventExamDays(event: any) {
    if (!event.scheduleDetails) return [];
    return [{ ...event.scheduleDetails, date: event.date }, ...(event.scheduleDetails.additionalDays ?? [])];
  }

  eventShiftTimes(
    schedule: any,
    shiftName: "morning" | "afternoon",
  ) {
    const shift = this.app.normalizeEventScheduleDetails(schedule)[shiftName];
    return [
      { label: "Chegada dos Coordenadores", time: shift?.coordinatorArrival },
      { label: "Chegada da Equipe", time: shift?.teamArrival },
      { label: "Conferência e Organização Final do Local", time: shift?.venueCheck },
      { label: "Abertura dos Portões", time: shift?.gatesOpen },
      { label: "Fechamento dos Portões", time: shift?.gatesClose },
      { label: "Início da Prova", time: shift?.examStart },
      {
        label: "Saída sem o Caderno de Questões",
        time: shift?.exitWithoutQuestionBooklet,
      },
      {
        label: "Saída com o Caderno de Questões",
        time: shift?.exitWithQuestionBooklet,
      },
      {
        label: "Término sem Tempo Adicional",
        time: shift?.examEndWithoutExtraTime,
      },
      {
        label: "Término com Tempo Adicional",
        time: shift?.examEndWithExtraTime,
      },
    ].filter((row) => !!row.time?.trim());
  }

  async addBoardMember(event: any) {
    let accounts: BoardAccount[];
    try {
      accounts = await firstValueFrom(this.boardReportApi.loadBoardAccounts());
    } catch (error) {
      this.app.showError(error, "Não foi possível carregar os responsáveis da banca.");
      return;
    }
    const linked = new Set((event.boardMembers ?? []).map((member: { user: BoardMember }) => member.user.id));
    const options = accounts
      .filter(account => !linked.has(account.id))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }))
      .map(account => ({ value: account.email, label: `${account.name} — ${account.email}` }));
    if (!options.length) {
      const result = await Swal.fire({
        icon: "info",
        title: "Nenhum responsável disponível",
        text: accounts.length
          ? "Todos os responsáveis cadastrados já estão vinculados a este evento."
          : "Cadastre um responsável da banca antes de vinculá-lo ao evento.",
        showCancelButton: true,
        confirmButtonText: "Ir para Responsáveis da banca",
        cancelButtonText: "Voltar",
      });
      if (result.isConfirmed) this.app.navigate("board-members");
      return;
    }
    const values = await this.app.formPopup("Vincular responsável da banca", [
      {
        name: "email", label: "Responsável da banca", type: "select", required: true,
        placeholder: "Selecione um responsável", options,
      },
    ], async (data) => {
      const user = await firstValueFrom(this.boardReportApi.addBoardMember(event.id, data));
      const members: { user: BoardMember }[] = event.boardMembers ?? [];
      event.boardMembers = [...members.filter((member) => member.user.id !== user.id), { user }].sort(
        (first, second) => first.user.name.localeCompare(second.user.name, "pt-BR", { sensitivity: "base" }),
      );
    });
    if (values) this.app.successAlert("Responsável vinculado", "O acesso ao relatório deste evento foi liberado.");
  }

  async removeBoardMember(event: any, user: BoardMember) {
    const result = await Swal.fire({
      icon: "warning",
      title: "Remover vínculo?",
      text: `${user.name} perderá acesso ao relatório de ${event.name}.`,
      showCancelButton: true,
      confirmButtonText: "Remover",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!result.isConfirmed) return;
    this.boardReportApi.removeBoardMember(event.id, user.id).subscribe({
      next: () => {
        event.boardMembers = event.boardMembers.filter((member: { user: BoardMember }) => member.user.id !== user.id);
        this.app.successAlert("Vínculo removido", "O acesso ao relatório deste evento foi revogado.");
      },
      error: (error) => this.app.showError(error, "Não foi possível remover o vínculo."),
    });
  }

  saveEvent() {
    if (this.app.savingEvent) return;
    const date = BrazilianDateAdapter.toApi(this.app.date);
    const additionalDays = this.app.additionalExamDays.map(({ date, schedule }) => ({
      date: BrazilianDateAdapter.toApi(date), morning: schedule.morning, afternoon: schedule.afternoon,
    }));
    const dates = [date, ...additionalDays.map((day) => day.date)];
    if (additionalDays.length && (dates.some((day) => !day) || new Set(dates).size !== dates.length)) {
      this.app.showError(null, "Informe datas de prova válidas e diferentes para cada dia.");
      return;
    }
    this.app.savingEvent = true;
    const editing = !!this.app.editingEventId;
    const payload = {
      name: this.app.eventName,
      organizer: this.app.organizer.trim().replace(/\s+/g, " "),
      date,
      scheduleDetails: {
        ...this.app.scheduleDetails,
        morning: { ...this.app.scheduleDetails.morning },
        afternoon: { ...this.app.scheduleDetails.afternoon },
        additionalDays,
      },
      entryTime: this.app.entryTime || undefined,
      exitNormal: this.app.exitNormal || undefined,
      exitExtra: this.app.exitExtra || undefined,
      teamArrival: this.app.teamArrival || undefined,
      teamDeparture: this.app.teamDeparture || undefined,
      venueContact: this.app.venueContact || undefined,
      venueWhatsapp: this.app.phoneDigits(this.app.venueWhatsapp) || undefined,
      paymentDate: BrazilianDateAdapter.toApi(this.app.paymentDate),
      mailbagsEnabled: this.app.eventMailbagsEnabled,
      onlineTraining: this.app.onlineTraining,
      trainingLink: this.app.trainingLink || undefined,
    };
    const request = this.app.editingEventId
      ? this.eventsApi.updateEvent(this.app.editingEventId, payload)
      : this.eventsApi.createEvent(payload);
    request.pipe(finalize(() => (this.app.savingEvent = false))).subscribe({
      next: (event) => {
        if (!editing) this.app.events = this.app.sortEventsByDate([event, ...this.app.events]);
        this.app.cancelEventEdit();
        if (this.app.selected?.id === event.id) this.app.refreshSelectedEvent();
        else this.app.load();
        this.app.successAlert(
          editing ? "Evento atualizado" : "Evento cadastrado",
          `“${event.name}” foi salvo com sucesso.`,
        );
      },
      error: (e) => this.app.showError(e, "Não foi possível salvar o evento."),
    });
  }

  editEvent(event: any) {
    this.app.editingEventId = event.id;
    this.app.eventName = event.name;
    this.app.organizer = event.organizer || "";
    this.app.date = BrazilianDateAdapter.fromApi(event.date);
    this.app.scheduleDetails = this.app.normalizeEventScheduleDetails(
      event.scheduleDetails,
    );
    this.app.additionalExamDays = (event.scheduleDetails?.additionalDays ?? []).map((day: any) => ({
      date: BrazilianDateAdapter.fromApi(day.date),
      schedule: this.app.normalizeEventScheduleDetails(day),
    }));
    this.app.entryTime = event.entryTime || "";
    this.app.exitNormal = event.exitNormal || "";
    this.app.exitExtra = event.exitExtra || "";
    this.app.teamArrival = event.teamArrival || "";
    this.app.teamDeparture = event.teamDeparture || "";
    this.app.venueContact = event.venueContact || "";
    this.app.venueWhatsapp = event.venueWhatsapp || "";
    this.app.paymentDate = BrazilianDateAdapter.fromApi(event.paymentDate);
    this.app.eventMailbagsEnabled = event.mailbagsEnabled !== false;
    this.app.onlineTraining = !!event.onlineTraining;
    this.app.trainingLink = event.trainingLink || "";
    this.app.showCreate = true;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async deleteEvent(event: any) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Excluir evento?",
      text: `${event.name} e todos os dados relacionados serão removidos.`,
      showCancelButton: true,
      confirmButtonText: "Excluir evento",
      cancelButtonText: "Cancelar",
      customClass: { confirmButton: "confirm-danger" },
    });
    if (!confirmation.isConfirmed) return;
    this.eventsApi.deleteEvent(event.id)
      .subscribe({
        next: () => {
          if (this.app.selected?.id === event.id) {
            this.app.selected = null;
            this.app.dashboard = null;
          }
          this.app.load();
          this.app.successAlert("Evento excluído", `${event.name} foi removido.`);
        },
        error: (e) => this.app.showError(e, "Não foi possível excluir o evento."),
      });
  }
}
