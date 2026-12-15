import { bindPopupMask, formatValue, maskInput, rawValue } from "../../shared/input-mask";
import { Directive, inject } from "@angular/core";
import { Router } from "@angular/router";
import { catchError, EMPTY, firstValueFrom, from, switchMap, tap } from "rxjs";
import Swal from "sweetalert2";
import { FeedbackService } from "../services/feedback.service";
import { SessionService } from "../services/session.service";
import type { Section } from "./section";
import { DirectoryParticipant } from "../../features/participants/models/participants.model";
import { RpaTemplateConfig, DEFAULT_RPA_TEMPLATE } from "../../features/payments/models/payments.model";
import { BoardAccount, BoardEventReport } from "../../features/board-report/models/board-report.model";
import { EventsService } from "../../features/events/services/events.service";
import { OperationsService } from "../../features/operations/services/operations.service";
import { PaymentsService } from "../../features/payments/services/payments.service";
import { downloadPdf } from "../../shared/download-pdf";
import { AuthService } from "../../features/auth/services/auth.service";
import { DashboardService } from "../../features/dashboard/services/dashboard.service";
import { ProfileService } from "../../features/profile/services/profile.service";
import { BoardReportService } from "../../features/board-report/services/board-report.service";
import { AdministrationService } from "../../features/administration/services/administration.service";
import { ParticipantsService } from "../../features/participants/services/participants.service";
import { FunctionsService } from "../../features/functions/services/functions.service";

@Directive()
export abstract class WorkspaceViewModel {
  private readonly eventsApi = inject(EventsService);
  private readonly operationsApi = inject(OperationsService);
  private readonly paymentsApi = inject(PaymentsService);
  private readonly authApi = inject(AuthService);
  private readonly dashboardApi = inject(DashboardService);
  private readonly profileApi = inject(ProfileService);
  private readonly boardReportApi = inject(BoardReportService);
  private readonly administrationApi = inject(AdministrationService);
  private readonly participantsApi = inject(ParticipantsService);
  private readonly functionsApi = inject(FunctionsService);
  private readonly feedback = inject(FeedbackService);
  readonly rsvpCode = new URLSearchParams(location.hash.slice(1)).get("presenca");
  readonly invitationCode = new URLSearchParams(location.hash.slice(1)).get("convite");
  private readonly session = inject(SessionService);
  get token() { return this.session.token; }
  set token(value: string) { this.session.token = value; }
  email = "";
  masterLoginEmail = "";
  masterCredentialEmail = "";
  masterCredentialName = "";
  masterCurrentPassword = "";
  password = "";
  showLoginPassword = false;
  showNewPassword = false;
  showConfirmPassword = false;
  error = "";
  mobileMenuOpen = false;
  user: any = null;
  events: any[] = [];
  participantRoster: any[] = [];
  participantDirectory: DirectoryParticipant[] = [];
  loadingParticipantDirectory = false;
  directoryLoadError = false;
  participantRosterSearch = "";
  loadingParticipantRoster = false;
  rosterLoadError = false;
  registrationRequests: any[] = [];
  loadingRegistrationRequests = false;
  registrationLoadError = false;
  registrationRequestsPanelExpanded = true;
  coordinatorFunctions: any[] = [];
  loadingCoordinatorFunctions = false;
  functionsLoadError = false;
  newCoordinatorFunctionName = "";
  newCoordinatorFunctionSpaceType = "SALA";
  rosterPanelExpanded: Record<string, boolean> = {};
  editingRosterParticipantId: string | null = null;
  editingRosterParticipantName = "";
  editingRosterParticipantCpf = "";
  editingRosterParticipantEmail = "";
  editingRosterParticipantPhone = "";
  editingRosterParticipantPixKey = "";
  editingRosterParticipantPixKeyType = "";
  paymentSaving: Record<string, boolean> = {};
  rpaTemplate: RpaTemplateConfig = { ...DEFAULT_RPA_TEMPLATE };
  rpaTemplateLoading = false;
  rpaTemplateSaving = false;
  selected: any = null;
  dashboard: any = null;
  personal: any = null;
  coordinatorAbsences: any[] = [];
  profile: any = null;
  boardAccounts: BoardAccount[] = [];
  loadingBoardAccounts = false;
  boardAccountsLoadError = false;
  boardReports: BoardEventReport[] = [];
  loadingBoardReports = false;
  boardReportsLoadError = false;
  masterCoordinators: any[] = [];
  loadingMasterCoordinators = false;
  masterCoordinatorsLoadError = false;
  masterLogs: any[] = [];
  loadingMasterLogs = false;
  masterLogsLoadError = false;
  masterFees: Record<string, number | null> = {};
  coordinatorSubscription: any = null;
  subscriptionBlocked: boolean | null = null;
  profileDraft: any = { name: "", phone: "", pixKey: "", pixKeyType: "", participantRegistrationFormUrl: "", participantRegistrationSheetUrl: "", participantRegistrationFormEditUrl: "" };
  googleFormsConnecting = false;
  googleFormsPopup: Window | null = null;
  showPixOnboarding = false;
  forcePasswordChange = false;
  newPassword = "";
  confirmPassword = "";
  savingMailbag = false;
  editingMailbagCheckId: string | null = null;
  mailbagCheckDraft: any = {};
  showCreate = false;
  editingEventId: string | null = null;
  eventName = "";
  organizer = "";
  organizerNames: string[] = [];
  organizerLoadFailed = false;

  date: Date | null = null;
  additionalExamDays: { date: Date | null; schedule: ReturnType<WorkspaceViewModel["normalizeEventScheduleDetails"]> }[] = [];
  scheduleDetails: any = {
    description: "",
    morning: {
      examType: "",
      coordinatorArrival: "",
      teamArrival: "",
      venueCheck: "",
      gatesOpen: "",
      gatesClose: "",
      examStart: "",
      exitWithoutQuestionBooklet: "",
      exitWithQuestionBooklet: "",
      examEndWithoutExtraTime: "",
      examEndWithExtraTime: "",
    },
    afternoon: {
      examType: "",
      coordinatorArrival: "",
      teamArrival: "",
      venueCheck: "",
      gatesOpen: "",
      gatesClose: "",
      examStart: "",
      exitWithoutQuestionBooklet: "",
      exitWithQuestionBooklet: "",
      examEndWithoutExtraTime: "",
      examEndWithExtraTime: "",
    },
  };
  entryTime = "";
  exitNormal = "";
  exitExtra = "";
  teamArrival = "";
  teamDeparture = "";
  venueContact = "";
  venueWhatsapp = "";
  paymentDate: Date | null = null;
  onlineTraining = false;
  trainingLink = "";
  newItem = "";
  quantity = 1;
  showParticipantForm = false;
  showVenueForm = false;
  participantName = "";
  participantEmail = "";
  participantSpaceId = "";
  participantFunctionId = "";
  participantArrivalTime = "";
  newFunctionName = "";
  newFunctionPay: number | null = null;
  venueName = "";
  venueAddress = "";
  venueNotes = "";
  floorNames: Record<string, string> = {};
  spaceNames: Record<string, string> = {};
  spaceTypes: Record<string, string> = {};
  spaceStaff: Record<string, number> = {};
  editingParticipantId: string | null = null;
  participantPanelExpanded: Record<string, boolean> = {};
  editingParticipantName = "";
  editingParticipantCpf = "";
  editingParticipantEmail = "";
  editingParticipantPhone = "";
  editingParticipantPixKey = "";
  editingParticipantPixKeyType = "";
  editingParticipantSpaceId = "";
  editingParticipantFunctionId = "";
  editingParticipantAdditionalTime = false;
  editingParticipantAdditionalPayAmount: number | null = null;
  editingParticipantFloorIds: string[] = [];
  editingParticipantAllFloors = false;
  readonly allFloorsOption = "__ALL_FLOORS__";
  editingParticipantArrivalTime = "";
  editingVenueId: string | null = null;
  editingVenueName = "";
  editingVenueAddress = "";
  editingVenueNotes = "";
  editingBuildingId: string | null = null;
  editingBuildingName = "";
  editingFloorId: string | null = null;
  editingFloorName = "";
  editingSpaceId: string | null = null;
  editingSpaceName = "";
  editingSpaceType = "SALA";
  editingSpaceStaff = 0;
  editingSpaceCapacity = 0;
  editingSpaceHasAdditionalTime = false;
  editingSpaceParticipantId = "";
  editingFunctionId: string | null = null;
  editingFunctionPay: number | null = null;
  editingChecklistId: string | null = null;
  editingChecklistDescription = "";
  editingChecklistQuantity = 1;
  assignmentDrafts: Record<string, any> = {};
  unassigningAssignmentId: string | null = null;
  selectedAssignmentUserId: string | null = null;
  private readonly router = inject(Router);
  private section: Section = "dashboard";
  openingPage = false;
  get activeSection(): Section { return this.section; }
  set activeSection(section: Section) {
    this.section = section;
    this.openCurrentPage();
  }

  protected openCurrentPage() {
    if (!this.token || this.forcePasswordChange || this.invitationCode !== null || this.rsvpCode !== null) return;
    const page = this.section;
    const path = page === "operations" ? "/events/manage" : "/" + page;
    this.openingPage = true;
    this.feedback.loads.track(() =>
      from(this.router.navigateByUrl(path, { skipLocationChange: true })),
    ).subscribe({
      complete: () => {
        if (this.section === page) this.openingPage = false;
      },
    });
  }

  loadingEvents = false;
  eventLoadError = false;
  loadingDashboard = false;
  dashboardLoadError = false;
  pendingCrudSection:
    | "structure"
    | "participants"
    | "coordination"
    | "mailbags"
    | "checklist"
    | "notices"
    | null = null;
  expandedPanels = {
    structure: false,
    participants: false,
    functions: false,
    coordination: false,
    mailbags: false,
    checklist: false,
    notices: false,
  };
  private handleGoogleFormsOAuthMessage = (event: MessageEvent) => {
    if (
      event.origin !== window.location.origin ||
      event.source !== this.googleFormsPopup ||
      event.data?.type !== "google-forms-oauth"
    )
      return;
    this.googleFormsPopup?.close();
    this.googleFormsPopup = null;
    if (event.data.success) {
      this.successAlert(
        "Conta Google conectada",
        event.data.message ||
          "As respostas serão sincronizadas automaticamente.",
      );
      this.loadOwnProfile();
    } else {
      this.showError(
        null,
        event.data.message || "Não foi possível conectar a conta Google.",
      );
    }
  };
  constructor() {
    if (this.invitationCode !== null || this.rsvpCode !== null) return;
    window.addEventListener("message", this.handleGoogleFormsOAuthMessage);
    const savedUser = localStorage.getItem("user");
    if (this.token && savedUser) {
      try {
        this.user = JSON.parse(savedUser);
        this.forcePasswordChange = !!this.user?.mustChangePassword;
        if (this.user?.role === "MASTER") this.section = "admin";
        if (this.user?.role === "RESPONSAVEL_BANCA") this.section = "board-report";
        if (!this.forcePasswordChange) this.load();
      } catch {
        this.logout();
      }
    } else if (this.token) {
      this.logout();
    }
  }
  syncTeam() {
    const event = this.selected;
    if (!event || this.activeSection !== "operations") return EMPTY;
    return this.operationsApi.checkTeamRsvp(event.id).pipe(
      switchMap((statuses) => {
        if (this.selected !== event) return EMPTY;
        const members = new Map<string, any>((event.participations ?? []).map((member: any) => [member.id, member]));
        if (statuses.length !== members.size || statuses.some((status) => {
          const member = members.get(status.id);
          return !member || (member.rsvpSentFor ?? null) !== status.rsvpSentFor ||
            (member.rsvpConfirmedFor ?? null) !== status.rsvpConfirmedFor;
        })) return this.reloadSelectedEvent(event.id);
        return EMPTY;
      }),
      catchError(() => EMPTY),
    );
  }
  sortEventsByDate(events: any[]) {
    return [...events].sort((first, second) => {
      const firstDate = first?.date ? String(first.date).slice(0, 10) : "9999-12-31";
      const secondDate = second?.date ? String(second.date).slice(0, 10) : "9999-12-31";
      return (
        firstDate.localeCompare(secondDate) ||
        String(first?.name || "").localeCompare(String(second?.name || ""), "pt-BR", {
          sensitivity: "base",
        })
      );
    });
  }
  private reconcileArrayById(current: any[], incoming: any[]) {
    const existingById = new Map(
      current
        .filter((item) => item && typeof item === "object" && item.id != null)
        .map((item) => [item.id, item]),
    );
    return incoming.map((item) => {
      if (!item || typeof item !== "object" || item.id == null) return item;
      const existing = existingById.get(item.id);
      if (!existing) return item;
      this.reconcileObjectInPlace(existing, item);
      return existing;
    });
  }
  private reconcileObjectInPlace(target: any, source: any) {
    for (const [key, value] of Object.entries(source)) {
      const current = target[key];
      if (Array.isArray(value)) {
        target[key] = this.reconcileArrayById(
          Array.isArray(current) ? current : [],
          value,
        );
      } else if (
        value &&
        typeof value === "object" &&
        !(value instanceof Date)
      ) {
        if (current && typeof current === "object" && !Array.isArray(current))
          this.reconcileObjectInPlace(current, value);
        else target[key] = value;
      } else {
        target[key] = value;
      }
    }
  }
  private reconcileEvents(events: any[]) {
    this.events = this.reconcileArrayById(
      this.events,
      this.sortEventsByDate(Array.isArray(events) ? events : []),
    );
    const selected = this.selected;
    if (!selected) return;
    const updatedSelected = this.events.find(
      (event) => event.id === selected.id,
    );
    if (!updatedSelected) return;
    if (updatedSelected !== selected) {
      this.reconcileObjectInPlace(selected, updatedSelected);
      this.events = this.events.map((event) =>
        event.id === selected.id ? selected : event,
      );
    }
    this.selected = selected;
  }
  formatBrazilianTime(time: string | null | undefined): string {
    if (!time) return "";
    return time.replace(/^(\d{1,2}):(\d{2})(?::\d{2})?$/, "$1h$2");
  }
  get canOpenOperations() {
    if (this.user?.role === "RESPONSAVEL_BANCA") return false;
    return (
      this.user?.role === "COORDENADOR" ||
      this.events.some((e) =>
        (e.assistants || []).some((a: any) => a.userId === this.user?.id),
      )
    );
  }
  get coordinatorAccessRestricted() {
    return this.user?.role === "COORDENADOR" && this.subscriptionBlocked === true;
  }
  get activeFunctions() {
    return (this.selected?.functions || []).filter((f: any) => f.active);
  }
  normalizeRpaTemplate(
    template: Partial<RpaTemplateConfig> | null | undefined,
  ): RpaTemplateConfig {
    return {
      title:
        typeof template?.title === "string"
          ? template.title
          : DEFAULT_RPA_TEMPLATE.title,
      firstStatement:
        typeof template?.firstStatement === "string"
          ? template.firstStatement
          : DEFAULT_RPA_TEMPLATE.firstStatement,
      firstSignature:
        typeof template?.firstSignature === "string"
          ? template.firstSignature
          : DEFAULT_RPA_TEMPLATE.firstSignature,
      secondStatement:
        typeof template?.secondStatement === "string"
          ? template.secondStatement
          : DEFAULT_RPA_TEMPLATE.secondStatement,
      secondSignature:
        typeof template?.secondSignature === "string"
          ? template.secondSignature
          : DEFAULT_RPA_TEMPLATE.secondSignature,
    };
  }
  loadRpaTemplate() {
    this.rpaTemplateLoading = true;
    this.paymentsApi.loadRpaTemplate()
      .subscribe({
        next: (response) => {
          this.rpaTemplate = this.normalizeRpaTemplate(response.rpaTemplate);
          this.rpaTemplateLoading = false;
        },
        error: (e) => {
          this.rpaTemplateLoading = false;
          this.showError(e, "Não foi possível carregar o modelo do RPA.");
        },
      });
  }
  get paymentEvents() {
    return this.user?.role === "COORDENADOR"
      ? this.events.filter((event) => Array.isArray(event.participations))
      : [];
  }
  sortHierarchyByName(items: any[] | null | undefined) {
    return [...(items || [])].sort((first, second) =>
      String(first?.name || "").localeCompare(
        String(second?.name || ""),
        "pt-BR",
        { numeric: true, sensitivity: "base" },
      ),
    );
  }
  sortedBuildings(venue: any) {
    return this.sortHierarchyByName(venue?.buildings);
  }
  sortedFloors(building: any) {
    return this.sortHierarchyByName(building?.floors);
  }
  private spaceTypeSortOrder(type: string | null | undefined) {
    if (type === "SALA" || type === "SALA_COORDENACAO") return 0;
    if (type === "CORREDOR") return 1;
    if (type === "BANHEIRO") return 2;
    return 3;
  }
  floorSpaces(floor: any) {
    const spaces: any[] = floor?.spaces?.length
      ? floor.spaces
      : (floor?.sectors || []).flatMap(
          (sector: any) => sector.spaces || [],
        );
    return [...spaces].sort(
      (first, second) =>
        this.spaceTypeSortOrder(first?.type) -
          this.spaceTypeSortOrder(second?.type) ||
        String(first?.name || "").localeCompare(
          String(second?.name || ""),
          "pt-BR",
          { numeric: true, sensitivity: "base" },
        ),
    );
  }
  get availableSpaces() {
    return (this.selected?.venues || []).flatMap((venue: any) =>
      this.sortedBuildings(venue).flatMap((building: any) =>
        this.sortedFloors(building).flatMap((floor: any) =>
          this.floorSpaces(floor).map((space: any) => ({
            id: space.id,
            name: space.name,
            type: space.type,
            floor: floor.name,
            floorCode: floor.code,
            building: building.name,
            venue: venue.name,
          })),
        ),
      ),
    );
  }
  get coordinatorRoomSpaces() {
    return this.availableSpaces.filter(
      (space: any) => space.type === "SALA_COORDENACAO",
    );
  }
  coordinatorRoomLabel() {
    if (!this.selected?.coordinatorSpaceId)
      return "Sala de coordenação não definida";
    const space = this.coordinatorRoomSpaces.find(
      (entry: any) => entry.id === this.selected.coordinatorSpaceId,
    );
    if (!space) return "Sala cadastrada não localizada";
    return `${space.venue} · ${space.building} · ${space.floor} · ${space.name}`;
  }
  get canManageSelectedEvent() {
    return (
      this.user?.role === "COORDENADOR" ||
      (this.selected?.assistants || []).some(
        (a: any) => a.userId === this.user?.id,
      )
    );
  }
  get dashboardSpaces() {
    const reported = this.dashboard?.spaces;
    if (reported?.length) {
      const availableSpaces = this.availableSpaces;
      const coordinatorRoomIds = new Set(
        availableSpaces
          .filter((space: any) => space.type === "SALA_COORDENACAO")
          .map((space: any) => space.id),
      );
      const spacesById = new Map<string, any>(
        availableSpaces.map(
          (space: any): [string, any] => [space.id, space],
        ),
      );
      const locationOrder = new Map<string, number>(
        availableSpaces.map(
          (space: any, index: number): [string, number] => [space.id, index],
        ),
      );
      return reported
        .filter(
          (space: any) =>
            space.type !== "SALA_COORDENACAO" &&
            !coordinatorRoomIds.has(space.id),
        )
        .map((space: any) => {
          const hierarchy = spacesById.get(space.id);
          return {
            ...space,
            building:
              hierarchy?.building ||
              space.building?.name ||
              space.building ||
              "Prédio não informado",
            floor:
              hierarchy?.floor ||
              space.floor?.name ||
              space.floor ||
              "Andar não informado",
          };
        })
        .sort((first: any, second: any) => {
          const firstOrder = locationOrder.get(first.id);
          const secondOrder = locationOrder.get(second.id);
          if (firstOrder !== undefined && secondOrder !== undefined)
            return firstOrder - secondOrder;
          if (firstOrder !== undefined) return -1;
          if (secondOrder !== undefined) return 1;
          const compareName = (firstName: any, secondName: any) =>
            String(firstName || "").localeCompare(
              String(secondName || ""),
              "pt-BR",
              { numeric: true, sensitivity: "base" },
            );
          return (
            compareName(
              first.venue?.name || first.venue,
              second.venue?.name || second.venue,
            ) ||
            compareName(first.building, second.building) ||
            compareName(first.floor, second.floor) ||
            this.spaceTypeSortOrder(first.type) -
              this.spaceTypeSortOrder(second.type) ||
            compareName(first.name, second.name)
          );
        });
    }
    return this.availableSpaces
      .filter((entry: any) => entry.type !== "SALA_COORDENACAO")
      .map((entry: any) => {
        const space = this.selected.venues
          .flatMap((v: any) =>
            v.buildings.flatMap((b: any) =>
              b.floors.flatMap((f: any) => this.floorSpaces(f)),
            ),
          )
          .find((s: any) => s.id === entry.id);
        const assigned = new Set(
          (this.selected.participations || [])
            .filter((p: any) =>
              (p.assignments || []).some(
                (a: any) =>
                  a.spaceId === entry.id || a.space?.id === entry.id,
              ),
            )
            .map((p: any) => p.id),
        ).size;
        const needed = space?.requiredStaff || 0;
        return {
          ...entry,
          type: space?.type || entry.type || "SALA",
          needed,
          assigned,
          status:
            assigned >= needed ? "COMPLETE" : assigned ? "PARTIAL" : "EMPTY",
        };
      });
  }
  escapePopupHtml(value: any) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }
  async formPopup(
    title: string,
    fields: any[],
    save?: (values: Record<string, string>) => Promise<void>,
  ): Promise<Record<string, string> | null> {
    const popupMask = (name: string) => {
      if (name === "phone") return "PHONE";
      if (name === "cpf") return "CPF";
      if (name === "monthlyFee") return "MONEY";
      if (name === "pixKey")
        return document.querySelector<HTMLSelectElement>("#popup-pixKeyType")?.value || "";
      return "";
    };
    const html = `<div class="swal-form-fields">${fields
      .map((field) => {
        const label = this.escapePopupHtml(field.label);
        const id = `popup-${field.name}`;
        let control: string;
        if (field.type === "select") {
          const placeholder = field.placeholder
            ? `<option value="" ${field.required ? "disabled" : ""} ${field.value ? "" : "selected"}>${this.escapePopupHtml(field.placeholder)}</option>`
            : "";
          const options = (field.options || [])
            .map(
              (option: any) =>
                `<option value="${this.escapePopupHtml(option.value)}" ${String(field.value || "") === String(option.value) ? "selected" : ""}>${this.escapePopupHtml(option.label)}</option>`,
            )
            .join("");
          control = `<label class="swal-form-label" for="${id}">${label}</label><select id="${id}" class="swal2-select" ${field.required ? "required" : ""}>${placeholder}${options}</select>`;
        } else {
          control = `<label class="swal-form-label" for="${id}">${label}</label><input id="${id}" class="swal2-input${field.uppercase ? " hierarchy-name" : ""}" type="${field.type || "text"}" ${field.inputmode ? `inputmode="${this.escapePopupHtml(field.inputmode)}"` : ""} ${Number.isInteger(field.maxlength) ? `maxlength="${field.maxlength}"` : ""} placeholder="${this.escapePopupHtml(field.placeholder || "")}" value="${this.escapePopupHtml(field.value ?? "")}" ${field.required ? "required" : ""} ${field.type === "number" ? `min="${field.min ?? 0}" step="${field.step || "any"}"` : ""}>`;
        }
        return `<div id="popup-field-${field.name}">${control}</div>`;
      })
      .join("")}</div>`;
    const result = await Swal.fire<Record<string, string>>({
      title,
      html,
      customClass: {
        popup: "swal-form-popup",
        confirmButton: "save-action",
        cancelButton: "cancel-action",
      },
      focusConfirm: false,
      showCancelButton: true,
      showLoaderOnConfirm: !!save,
      allowOutsideClick: () => !Swal.isLoading(),
      allowEscapeKey: () => !Swal.isLoading(),
      confirmButtonText: "Salvar",
      cancelButtonText: "Cancelar",
      didOpen: () => {
        document
          .querySelector<HTMLInputElement>(
            ".swal2-popup .swal2-input, .swal2-popup .swal2-select",
          )
          ?.focus();
        for (const field of fields) {
          const input = document.getElementById(`popup-${field.name}`);
          if (field.clearable && input instanceof HTMLInputElement) {
            input.parentElement?.classList.add("swal-clearable");
            const clear = document.createElement("button");
            clear.type = "button";
            clear.textContent = "Limpar";
            clear.title = `Limpar: ${field.label}`;
            clear.setAttribute("aria-label", clear.title);
            const updateClear = () => { clear.hidden = !input.value; };
            input.addEventListener("input", updateClear);
            clear.addEventListener("click", () => {
              input.value = "";
              input.dispatchEvent(new Event("input", { bubbles: true }));
              input.focus();
            });
            input.before(clear);
            updateClear();
          }
          if (input instanceof HTMLInputElement && (popupMask(field.name) || field.name === "pixKey")) {
            bindPopupMask(input, () => popupMask(field.name));
            if (field.name === "pixKey")
              document.getElementById("popup-pixKeyType")?.addEventListener("change", () =>
                maskInput(input, popupMask(field.name)));
          }
          if (input instanceof HTMLSelectElement && field.options?.some((option: any) => option.hint)) {
            const hint = document.createElement("small");
            hint.id = input.id + "-hint";
            hint.className = "muted";
            hint.setAttribute("aria-live", "polite");
            input.after(hint);
            input.setAttribute("aria-describedby", hint.id);
            const updateHint = () => {
              hint.textContent = field.options.find((option: any) => option.value === input.value)?.hint || "";
              hint.hidden = !hint.textContent;
            };
            input.addEventListener("change", updateHint);
            updateHint();
          }
          const rule = field.visibleWhen || field.hiddenWhen;
          if (!rule) continue;
          const source = document.getElementById(
            `popup-${rule.field}`,
          ) as HTMLInputElement | HTMLSelectElement | null;
          const container = document.getElementById(`popup-field-${field.name}`);
          const updateVisibility = () => {
            if (container)
              container.hidden =
                field.hiddenWhen
                  ? source?.value === rule.value
                  : source?.value !== rule.value;
          };
          source?.addEventListener("change", updateVisibility);
          updateVisibility();
        }
      },
      preConfirm: async () => {
        const values: Record<string, string> = {};
        for (const field of fields) {
          const element = document.getElementById(`popup-${field.name}`) as
            | HTMLInputElement
            | HTMLSelectElement
            | null;
          const value = rawValue(String(element?.value || "").trim(), popupMask(field.name));
          const isHidden =
            document.getElementById(`popup-field-${field.name}`)?.hidden ||
            false;
          if (field.required && !value && !isHidden) {
            Swal.showValidationMessage(
              `Preencha o campo ${field.label.toLowerCase()}.`,
            );
            return false;
          }
          if (
            !isHidden &&
            field.type === "number" &&
            value !== "" &&
            (!Number.isFinite(Number(value)) ||
              Number(value) < Number(field.min ?? 0))
          ) {
            Swal.showValidationMessage(
              `${field.label} deve ser no mínimo ${field.min ?? 0}.`,
            );
            return false;
          }
          values[field.name] = value;
        }
        if (save) {
          try {
            await save(values);
          } catch (error: any) {
            const message = error?.error?.message;
            Swal.showValidationMessage(
              Array.isArray(message) ? message.join(", ")
                : typeof message === "string" ? message : "Não foi possível salvar o cadastro.",
            );
            return false;
          }
        }
        return values;
      },
    });
    return result.isConfirmed ? result.value || null : null;
  }
  navigate(section: Section) {
    this.mobileMenuOpen = false;
    if (this.user?.role === "RESPONSAVEL_BANCA") {
      this.activeSection = "board-report";
      this.loadBoardReports();
      return;
    }
    if (section === "board-report") section = "dashboard";
    if (this.user?.role === "MASTER" && ["events", "operations", "participants", "functions", "payments"].includes(section)) section = "admin";
    if (this.coordinatorAccessRestricted && section !== "profile") section = "profile";
    if (section === "operations" && !this.canOpenOperations)
      section = "dashboard";
    if ((section === "participants" || section === "board-members") && this.user?.role !== "COORDENADOR")
      section = "dashboard";
    if (section === "functions" && this.user?.role !== "COORDENADOR")
      section = "dashboard";
    if (section === "payments" && this.user?.role !== "COORDENADOR")
      section = "dashboard";
    if (this.user?.role !== "MASTER" && (section === "admin" || section === "master-coordinators" || section === "master-logs")) section = "dashboard";
    this.activeSection = section;
    this.error = "";
    if (section === "profile") {
      this.loadOwnProfile();
      if (this.user?.role === "COORDENADOR") this.loadCoordinatorSubscription();
    }
    if (section === "participants") {
      this.loadParticipantRoster();
      this.loadParticipantDirectory();
    }
    if (section === "functions") this.loadCoordinatorFunctions();
    if (section === "payments") {
      this.loadRpaTemplate();
      for (const event of this.paymentEvents) this.loadNotifications(event);
    }
    if (section !== "operations") {
      this.pendingCrudSection = null;
      localStorage.removeItem("selectedEventId");
      this.selected = null;
      this.dashboard = null;
      this.loadingDashboard = false;
    }
    if (section === "master-coordinators") this.loadMasterCoordinators();
    if (section === "master-logs") this.loadMasterLogs();
    if (section === "board-members") this.loadBoardAccounts();
  }
  navigateToCrud(
    section: "structure" | "participants" | "coordination" | "mailbags" | "checklist" | "notices",
  ) {
    this.mobileMenuOpen = false;
    this.activeSection = "operations";
    this.error = "";
    this.pendingCrudSection = section;
    this.expandedPanels[section] = true;
    if (this.selected && document.getElementById("crud-" + section)) this.scrollToCrud(section);
  }
  scrollToCrud(section: string) {
    setTimeout(() => {
      if (this.pendingCrudSection !== section) return;
      const panel = document.getElementById(`crud-${section}`);
      if (!panel) return;
      panel.scrollIntoView({ behavior: "smooth", block: "start" });
      this.pendingCrudSection = null;
    }, 120);
  }
  normalizeEventScheduleDetails(details: any = null) {
    const legacyTime = (shift: "morning" | "afternoon", activityName: string) =>
      details?.activities?.find(
        (activity: any) =>
          String(activity?.activity || "").toLocaleLowerCase("pt-BR") ===
          activityName.toLocaleLowerCase("pt-BR"),
      )?.[shift] || "";
    const normalizeShift = (shift: "morning" | "afternoon") => {
      const previous = details?.[shift] || {};
      return {
        examType: previous.examType || "",
        coordinatorArrival:
          previous.coordinatorArrival ||
          legacyTime(shift, "Chegada dos Coordenadores"),
        teamArrival:
          previous.teamArrival ||
          legacyTime(shift, "Chegada da Equipe de Aplicação"),
        venueCheck:
          previous.venueCheck ||
          legacyTime(shift, "Conferência e Organização Final do Local"),
        gatesOpen:
          previous.gatesOpen || legacyTime(shift, "Abertura dos Portões"),
        gatesClose:
          previous.gatesClose || legacyTime(shift, "Fechamento dos Portões"),
        examStart:
          previous.examStart ||
          previous.startTime ||
          legacyTime(shift, "Início da Prova"),
        exitWithoutQuestionBooklet:
          previous.exitWithoutQuestionBooklet ||
          legacyTime(shift, "Saída SEM o Caderno de Questões"),
        exitWithQuestionBooklet:
          previous.exitWithQuestionBooklet ||
          legacyTime(shift, "Saída COM o Caderno de Questões"),
        examEndWithoutExtraTime:
          previous.examEndWithoutExtraTime ||
          previous.endTime ||
          legacyTime(shift, "Término da Prova SEM Tempo Adicional"),
        examEndWithExtraTime:
          previous.examEndWithExtraTime ||
          legacyTime(shift, "Término da Prova COM Tempo Adicional"),
      };
    };
    return {
      description: details?.description || "",
      morning: normalizeShift("morning"),
      afternoon: normalizeShift("afternoon"),
    };
  }
  beginCreateEvent() {
    this.cancelEventEdit();
    this.activeSection = "events";
    this.showCreate = true;
  }
  async downloadRecovery() {
    await Swal.fire({
      title: "Baixar PDF da senha",
      text: "Cole o código recebido no WhatsApp antes de entrar. Ele permite um único download em até 15 minutos. O arquivo contém a senha provisória. Não o compartilhe.",
      input: "password",
      inputLabel: "Código de download",
      inputAttributes: { autocomplete: "off", maxlength: "60" },
      confirmButtonText: "Baixar PDF",
      cancelButtonText: "Cancelar",
      showCancelButton: true,
      showLoaderOnConfirm: true,
      allowOutsideClick: () => !Swal.isLoading(),
      preConfirm: async (value: string) => {
        const code = value.trim();
        if (!/^[A-Za-z0-9_-]{43}$/.test(code)) {
          Swal.showValidationMessage("Cole o código de download completo.");
          return false;
        }
        try {
          const file = await firstValueFrom(this.authApi.downloadRecovery(code));
          downloadPdf(file, "senha-provisoria.pdf");
          return true;
        } catch {
          Swal.showValidationMessage("Não foi possível baixar. Verifique a conexão e se o código ainda é válido e não foi utilizado.");
          return false;
        }
      },
    });
  }

  async forgotPassword(): Promise<void> {
    const result = await Swal.fire<{ message: string }>({
      title: "Recuperar acesso",
      text: "Informe o e-mail de login. A senha provisória será enviada ao WhatsApp cadastrado.",
      input: "email",
      inputLabel: "E-mail de acesso",
      inputValue: this.email,
      inputAttributes: { autocomplete: "email", maxlength: "254", required: "true" },
      showCancelButton: true,
      confirmButtonText: "Solicitar senha",
      cancelButtonText: "Cancelar",
      showLoaderOnConfirm: true,
      allowOutsideClick: () => !Swal.isLoading(),
      preConfirm: async (email: string) => {
        if (!email.trim()) {
          Swal.showValidationMessage("Informe o e-mail de acesso.");
          return false;
        }
        try {
          return await firstValueFrom(this.authApi.forgotPassword({ email: email.trim() }));
        } catch {
          Swal.showValidationMessage("Não foi possível registrar a solicitação. Confira o e-mail e tente novamente.");
          return false;
        }
      },
    });
    if (!result.isConfirmed || !result.value) return;
    await Swal.fire({
      icon: "info",
      title: "Solicitação registrada",
      text: result.value.message + " Para obter o PDF, use o código da mensagem em “Baixar PDF da senha” antes de entrar.",
      confirmButtonText: "Entendi",
    });
  }

  login() {
    this.error = "";
    this.authApi.login({
        email: this.email,
        password: this.password,
      })
      .subscribe({
        next: (r) => {
          this.token = r.accessToken;
          this.user = r.user;
          this.masterLoginEmail = r.user.role === "MASTER" ? r.user.email : "";
          this.forcePasswordChange = !!r.user.mustChangePassword;
          localStorage.setItem("token", this.token);
          localStorage.setItem("user", JSON.stringify(this.user));
          this.activeSection = r.user.role === "MASTER" ? "admin"
            : r.user.role === "RESPONSAVEL_BANCA" ? "board-report" : "dashboard";
          if (!this.forcePasswordChange) this.load();
        },
        error: () => (this.error = "E-mail ou senha inválidos."),
      });
  }
  changeTemporaryPassword() {
    if (this.newPassword.length < 8) {
      this.error = "A senha deve ter ao menos 8 caracteres.";
      return;
    }
    if (this.newPassword !== this.confirmPassword) {
      this.error = "As senhas não conferem.";
      return;
    }
    this.authApi.changeTemporaryPassword({ password: this.newPassword })
      .subscribe({
        next: (r) => {
          this.token = r.accessToken;
          this.user = r.user;
          localStorage.setItem("token", this.token);
          localStorage.setItem("user", JSON.stringify(this.user));
          this.forcePasswordChange = false;
          this.openCurrentPage();
          this.error = "";
          this.newPassword = "";
          this.confirmPassword = "";
          this.load();
        },
        error: (e) =>
          (this.error =
            e.error?.message || "Não foi possível salvar a nova senha."),
      });
  }
  completeMasterSetup() {
    const email = this.masterLoginEmail.trim().toLowerCase();
    if (!email || email === String(this.user?.email || "").toLowerCase()) {
      this.error = "Informe um e-mail de acesso diferente do e-mail inicial.";
      return;
    }
    if (this.newPassword.length < 12) {
      this.error = "A senha master deve ter ao menos 12 caracteres.";
      return;
    }
    if (this.newPassword !== this.confirmPassword) {
      this.error = "As senhas não conferem.";
      return;
    }
    this.authApi.completeMasterSetup({ email, password: this.newPassword }).subscribe({
      next: (r) => {
        this.token = r.accessToken;
        this.user = r.user;
        localStorage.setItem("token", this.token);
        localStorage.setItem("user", JSON.stringify(this.user));
        this.forcePasswordChange = false;
        this.error = "";
        this.email = r.user.email;
        this.masterLoginEmail = r.user.email;
        this.password = "";
        this.newPassword = "";
        this.confirmPassword = "";
        this.activeSection = "admin";
        this.load();
      },
      error: (e) => (this.error = e.error?.message || "Não foi possível atualizar as credenciais master."),
    });
  }
  toggleMobileMenu() {
    this.mobileMenuOpen = !this.mobileMenuOpen;
  }
  logout() {
    this.feedback.loads.cancel();
    this.mobileMenuOpen = false;
    this.forcePasswordChange = false;
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem("selectedEventId");
    this.token = "";
    void this.router.navigateByUrl("/", { skipLocationChange: true });
    this.user = null;
    this.events = [];
    this.boardReports = [];
    this.boardAccounts = [];
    this.participantRoster = [];
    this.participantDirectory = [];
    this.selected = null;
    this.dashboard = null;
    this.loadingDashboard = false;
  }
  load() {
    if (!this.token || !this.user) return;
    if (this.user.role === "RESPONSAVEL_BANCA") {
      this.loadBoardReports();
      return;
    }
    if (this.user.role === "MASTER") {
      this.loadOwnProfile();
      return;
    }
    if (this.user.role === "COORDENADOR") {
      this.subscriptionBlocked = null;
      this.loadCoordinatorFunctions();
    }
    this.loadingEvents = true;
    this.eventLoadError = false;
    this.eventsApi.listEvents()
      .subscribe({
        next: (r) => {
          const selectedEventId = this.selected?.id;
          this.reconcileEvents(r);
          if (this.user?.role === "COORDENADOR")
            this.loadParticipantRoster();
          if (selectedEventId) {
            if (!this.events.some((event) => event.id === selectedEventId)) {
              this.navigate("events");
            }
          } else {
            const savedEventId = localStorage.getItem("selectedEventId");
            if (savedEventId) {
              const event = this.events.find((e) => e.id === savedEventId);
              if (event) this.openEvent(event);
              else localStorage.removeItem("selectedEventId");
            }
          }
          this.loadingEvents = false;
          if (
            this.activeSection === "operations" &&
            this.selected &&
            this.user?.role === "COORDENADOR"
          )
            this.loadNotifications();
        },
        error: (e) => {
          this.loadingEvents = false;
          if (e.status === 401) {
            this.logout();
            this.error = "Sua sessão expirou. Entre novamente.";
          } else if (e.status === 403 && String(e.error?.message || "").includes("Defina o e-mail de acesso")) {
            this.logout();
            this.error = "Entre novamente para concluir a troca obrigatória das credenciais.";
          } else if (e.status === 403 && String(e.error?.message || "").includes("Mensalidade pendente")) {
            this.subscriptionBlocked = true;
            this.activeSection = "profile";
            this.selected = null;
            localStorage.removeItem("selectedEventId");
            this.error = "A mensalidade está pendente. Consulte o valor e o status em Meu perfil.";
          } else {
            this.eventLoadError = true;
            this.showError(e, "Não foi possível carregar os eventos.");
          }
        },
      });
    if (this.user?.role === "COORDENADOR")
      this.dashboardApi.absences()
        .subscribe({
          next: (r) =>
            (this.coordinatorAbsences = [...r].sort((first, second) => {
              const firstDate = first?.date ? String(first.date).slice(0, 10) : "9999-12-31";
              const secondDate = second?.date ? String(second.date).slice(0, 10) : "9999-12-31";
              return firstDate.localeCompare(secondDate) || String(first?.event || "").localeCompare(String(second?.event || ""), "pt-BR", { sensitivity: "base" });
            })),
          error: () => (this.coordinatorAbsences = []),
        });
    if (this.user?.role === "PARTICIPANTE")
      this.dashboardApi.personalEvents()
        .subscribe({
          next: (r) => (this.personal = r),
          error: () => (this.personal = null),
        });
    this.loadOwnProfile();
    if (this.user?.role === "COORDENADOR") this.loadCoordinatorSubscription();
  }

  loadCoordinatorSubscription() {
    this.profileApi.loadCoordinatorSubscription().subscribe({
      next: (value) => {
        this.coordinatorSubscription = value;
        const paidUntil = value.paidUntil ? new Date(value.paidUntil).getTime() : 0;
        this.subscriptionBlocked = !value.vipAccess && (Number(value.monthlyFee || 0) <= 0 || paidUntil <= Date.now());
        if (this.subscriptionBlocked) {
          this.activeSection = "profile";
          this.selected = null;
          localStorage.removeItem("selectedEventId");
        }
      },
      error: () => (this.coordinatorSubscription = null),
    });
  }
  loadOwnProfile() {
    this.profileApi.loadOwnProfile().subscribe({
      next: (r) => {
        this.profile = r;
        this.profileDraft = { name: r.name, phone: rawValue(r.phone || "", "PHONE"), pixKey: r.pixKey || "", pixKeyType: r.pixKeyType || "", participantRegistrationFormUrl: r.participantRegistrationFormUrl || "", participantRegistrationSheetUrl: r.participantRegistrationSheetUrl || "", participantRegistrationFormEditUrl: r.participantRegistrationFormEditUrl || "" };
        if (this.user?.role === "MASTER") {
          this.masterCredentialEmail = r.email;
          this.masterCredentialName = r.name;
        }
        this.showPixOnboarding = this.user?.role === "PARTICIPANTE" && !r.pixKey;
      },
      error: () => (this.profile = null),
    });
  }
  private loadBoardReports() {
    const token = this.token;
    this.loadingBoardReports = true;
    this.boardReportsLoadError = false;
    this.boardReports = [];
    this.boardReportApi.loadBoardReports().subscribe({
      next: (rows) => {
        if (this.token !== token) return;
        this.boardReports = rows;
        this.loadingBoardReports = false;
      },
      error: (e) => {
        if (this.token !== token) return;
        this.loadingBoardReports = false;
        this.boardReportsLoadError = true;
        this.showError(e, "Não foi possível carregar o relatório de presença.");
      },
    });
  }

  private loadBoardAccounts() {
    if (this.user?.role !== "COORDENADOR" || this.coordinatorAccessRestricted) return;
    const token = this.token;
    this.loadingBoardAccounts = true;
    this.boardAccountsLoadError = false;
    this.boardReportApi.loadBoardAccounts().subscribe({
      next: (rows) => {
        if (this.token !== token) return;
        this.boardAccounts = rows;
        this.loadingBoardAccounts = false;
      },
      error: (e) => {
        if (this.token !== token) return;
        this.loadingBoardAccounts = false;
        this.boardAccountsLoadError = true;
        this.showError(e, "Não foi possível carregar os responsáveis da banca.");
      },
    });
  }

  async createBoardMember() {
    if (this.user?.role !== "COORDENADOR" || this.coordinatorAccessRestricted) return;
    const values = await this.formPopup("Cadastrar responsável da banca", [
      { name: "name", label: "Nome completo", maxlength: 120, required: true },
      { name: "email", label: "E-mail de acesso", type: "email", maxlength: 254, required: true },
      { name: "phone", label: "WhatsApp com DDD", type: "tel", placeholder: "(21) 99999-9999", maxlength: 30, required: true },
    ], async (data) => {
      await firstValueFrom(this.boardReportApi.createBoardMember(data));
      this.loadBoardAccounts();
    });
    if (values) this.successAlert("Responsável cadastrado", "Oriente a pessoa a usar “Esqueci minha senha” para receber a senha provisória no WhatsApp cadastrado.");
  }

  loadMasterCoordinators() {
    this.loadingMasterCoordinators = true;
    this.masterCoordinatorsLoadError = false;
    this.administrationApi.loadMasterCoordinators().subscribe({
      next: (rows) => {
        this.loadingMasterCoordinators = false;
        this.masterCoordinators = rows || [];
        this.masterFees = Object.fromEntries(this.masterCoordinators.map((row) => [row.id, row.monthlyFee == null ? 0 : Number(row.monthlyFee)]));
      },
      error: (e) => {
        this.loadingMasterCoordinators = false;
        this.masterCoordinatorsLoadError = true;
        this.showError(e, "Não foi possível carregar os coordenadores.");
      },
    });
  }
  private loadMasterLogs() {
    this.loadingMasterLogs = true;
    this.masterLogsLoadError = false;
    this.administrationApi.loadMasterLogs().subscribe({
      next: (rows) => {
        this.masterLogs = rows || [];
        this.loadingMasterLogs = false;
      },
      error: (e) => {
        this.masterLogs = [];
        this.loadingMasterLogs = false;
        this.masterLogsLoadError = true;
        this.showError(e, "Não foi possível carregar os logs do sistema.");
      },
    });
  }
  async createCoordinator() {
    const values = await this.formPopup("Cadastrar coordenador", [
      { name: "name", label: "Nome completo", required: true },
      { name: "email", label: "E-mail de acesso", type: "email", required: true },
      { name: "phone", label: "WhatsApp", type: "tel", maxlength: 30, placeholder: "(21) 99999-9999", required: true },
      { name: "monthlyFee", label: "Mensalidade (R$; informe 0 para plano VIP)", type: "number", min: 0, step: 0.01, required: true },
    ]);
    if (!values) return;
    this.administrationApi.createCoordinator({ ...values, monthlyFee: Number(values.monthlyFee) }).subscribe({
      next: (result) => {
        this.loadMasterCoordinators();
        this.successAlert("Coordenador cadastrado", `Oriente ${result.coordinator.name} a usar “Esqueci minha senha” na tela de login para receber a senha provisória pelo WhatsApp.`);
      },
      error: (e) => this.showError(e, "Não foi possível cadastrar o coordenador."),
    });
  }
  phoneDigits(value: string | null | undefined): string {
    return String(value || "").replace(/\D/g, "");
  }
  cpfDigits(value: string | null | undefined): string {
    return String(value || "").replace(/\D/g, "").slice(0, 11);
  }
  formatBrazilianCpf(value: string | null | undefined): string {
    return formatValue(value || "", "CPF");
  }
  formatBrazilianPhone(value: string | null | undefined): string {
    return formatValue(value || "", "PHONE");
  }
  saveProfile(onboarding = false) {
    const registrationLinks = {
      participantRegistrationFormUrl:
        this.profileDraft.participantRegistrationFormUrl || "",
      participantRegistrationSheetUrl:
        this.profileDraft.participantRegistrationSheetUrl || "",
      participantRegistrationFormEditUrl:
        this.profileDraft.participantRegistrationFormEditUrl || "",
    };
    this.profileApi.saveProfile({
          name: this.profileDraft.name,
          phone: rawValue(this.profileDraft.phone || "", "PHONE"),
          pixKey: rawValue(this.profileDraft.pixKey || "", this.profileDraft.pixKeyType),
          pixKeyType: this.profileDraft.pixKeyType,
        })
      .subscribe({
        next: (r) => {
          this.profile = { registrationInvite: this.profile?.registrationInvite, ...r, ...registrationLinks };
          this.profileDraft = {
            name: r.name,
            phone: rawValue(r.phone || "", "PHONE"),
            pixKey: r.pixKey || "",
            pixKeyType: r.pixKeyType || "",
            ...registrationLinks,
          };
          this.user = { ...this.user, name: r.name };
          localStorage.setItem("user", JSON.stringify(this.user));
          this.showPixOnboarding = false;
          this.successAlert("Perfil salvo", "Seus dados foram atualizados.");
        },
        error: (e) => this.showError(e, "Não foi possível salvar o perfil."),
      });
  }
  savingEvent = false;
  cancelEventEdit() {
    this.showCreate = false;
    this.editingEventId = null;
    this.eventName = "";
    this.organizer = "";
    this.date = null;
    this.additionalExamDays = [];
    this.scheduleDetails = this.normalizeEventScheduleDetails();
    this.entryTime = "";
    this.exitNormal = "";
    this.exitExtra = "";
    this.teamArrival = "";
    this.teamDeparture = "";
    this.venueContact = "";
    this.venueWhatsapp = "";
    this.paymentDate = null;
    this.onlineTraining = false;
    this.trainingLink = "";
  }
  openEvent(event: any) {
    this.selected = event;
    this.activeSection = "operations";
    if (this.pendingCrudSection) this.scrollToCrud(this.pendingCrudSection);
    this.dashboard = null;
    this.loadingDashboard = true;
    this.dashboardLoadError = false;
    localStorage.setItem("selectedEventId", event.id);
    this.loadMailbags();
    if (this.user?.role === "COORDENADOR") this.loadNotifications();
    this.operationsApi.openEvent(event.id)
      .subscribe({
        next: (r) => {
          if (this.selected?.id !== event.id) return;
          this.dashboard = r;
          this.loadingDashboard = false;
          this.dashboardLoadError = false;
        },
        error: (e) => {
          if (this.selected?.id !== event.id) return;
          this.loadingDashboard = false;
          this.dashboardLoadError = true;
          this.showError(e, "Não foi possível abrir o painel do evento.");
        },
      });
  }
  refreshSelectedEvent() {
    const eventId = this.selected?.id;
    if (!eventId) {
      this.load();
      return;
    }
    this.reloadSelectedEvent(eventId).subscribe({
      error: (e) => this.showError(e, "Não foi possível atualizar os dados do evento."),
    });
  }
  private reloadSelectedEvent(eventId: string) {
    return this.eventsApi.listEvents().pipe(
      tap((events) => {
        if (this.selected?.id !== eventId) return;
        this.reconcileEvents(events);
        const updatedEvent = this.events.find((event) => event.id === eventId);
        if (!updatedEvent) {
          this.navigate("events");
          return;
        }
        this.loadMailbags();
        if (this.user?.role === "COORDENADOR") this.loadNotifications();
        this.operationsApi.openEvent(eventId)
          .subscribe({
            next: (dashboard) => {
              if (this.selected?.id === eventId) {
                this.dashboard = dashboard;
                this.loadingDashboard = false;
                this.dashboardLoadError = false;
              }
            },
            error: (e) => {
              if (this.selected?.id === eventId) {
                this.loadingDashboard = false;
                this.dashboardLoadError = true;
                this.showError(e, "Não foi possível atualizar o resumo do evento.");
              }
            },
          });
      }),
    );
  }
  participantsAtSpace(space: any) {
    return (this.selected?.participations || [])
      .filter((p: any) =>
        (p.assignments || []).some(
          (a: any) => a.spaceId === space.id || a.space?.id === space.id,
        ),
      )
      .map((p: any) => {
        const a = p.assignments.find(
          (x: any) => x.spaceId === space.id || x.space?.id === space.id,
        );
        return {
          assignmentId: a?.id,
          participationId: p.id,
          userId: p.userId,
          user: p.user,
          name: p.user?.name || "Membro da equipe",
          function: a?.function?.name || "Função não informada",
          arrivalTime: a?.arrivalTime,
          additionalTime: a?.additionalTime === true,
          additionalPayAmount: Number(a?.additionalPayAmount) || 0,
        };
      });
  }
  spaceParticipantsLabel(space: any) {
    return this.participantsAtSpace(space)
      .map((participant: any) => participant.name)
      .join(", ");
  }
  participantSpaceIdFor(participant: any) {
    const assignment = participant.assignments?.[0];
    return assignment?.spaceId || assignment?.space?.id || "";
  }
  fullLocationCode(...parts: any[]) {
    return parts
      .map((part) => part?.code)
      .filter(Boolean)
      .join("-");
  }
  spaceTypeLabel(type: string | null | undefined) {
    if (!type) return "Tipo não definido";
    return (
      (
        {
          SALA: "Sala",
          CORREDOR: "Corredor",
          BANHEIRO: "Banheiro",
          SALA_COORDENACAO: "Sala de coordenação",
          ANDAR: "Andar",
        } as Record<string, string>
      )[type] || type
    );
  }
  participantPixDisplay(participant: any): string {
    const pixKey = String(participant?.pixKey || "").trim();
    if (!pixKey) return "Não informada";
    const pixKeyType = String(participant?.pixKeyType || "").trim();
    return pixKeyType ? `${pixKeyType}: ${formatValue(pixKey, pixKeyType)}` : pixKey;
  }
  loadParticipantRoster() {
    this.loadingParticipantRoster = true;
    this.rosterLoadError = false;
    this.loadRegistrationRequests();
    this.participantsApi.loadParticipantRoster()
      .subscribe({
        next: (participants) => {
          this.participantRoster = participants;
          this.loadingParticipantRoster = false;
        },
        error: (e) => {
          this.loadingParticipantRoster = false;
          this.rosterLoadError = true;
          this.showError(e, "Não foi possível carregar sua lista de participantes.");
        },
      });
  }
  loadRegistrationRequests() {
    this.loadingRegistrationRequests = true;
    this.registrationLoadError = false;
    this.participantsApi.loadRegistrationRequests()
      .subscribe({
        next: (requests) => {
          this.registrationRequests = requests;
          this.loadingRegistrationRequests = false;
        },
        error: (e) => {
          this.loadingRegistrationRequests = false;
          this.registrationLoadError = true;
          this.showError(e, "Não foi possível carregar as solicitações de cadastro.");
        },
      });
  }
  loadParticipantDirectory() {
    this.loadingParticipantDirectory = true;
    this.directoryLoadError = false;
    this.participantsApi.loadParticipantDirectory().subscribe({
      next: (participants) => {
        this.participantDirectory = participants;
        this.loadingParticipantDirectory = false;
      },
      error: (e) => {
        this.directoryLoadError = true;
        this.showError(e, "Não foi possível carregar o catálogo de participantes.");
        this.loadingParticipantDirectory = false;
      },
    });
  }
  loadCoordinatorFunctions() {
    this.loadingCoordinatorFunctions = true;
    this.functionsLoadError = false;
    this.functionsApi.loadCoordinatorFunctions()
      .subscribe({
        next: (functions) => {
          this.coordinatorFunctions = functions;
          this.loadingCoordinatorFunctions = false;
        },
        error: (e) => {
          this.loadingCoordinatorFunctions = false;
          this.functionsLoadError = true;
          this.showError(e, "Não foi possível carregar o catálogo de funções.");
        },
      });
  }
  async addRosterParticipant() {
    const values = await this.formPopup("Adicionar participante à lista", [
      { name: "name", label: "Nome completo", required: true },
      {
        name: "cpf",
        label: "CPF",
        placeholder: "000.000.000-00",
        inputmode: "numeric",
        maxlength: 14,
      },
      { name: "email", label: "E-mail", type: "email", required: true },
      {
        name: "phone",
        label: "WhatsApp",
        type: "tel",
        placeholder: "(21) 99999-9999",
      },
      {
        name: "pixKeyType",
        label: "Tipo de chave Pix",
        type: "select",
        placeholder: "Sem chave Pix",
        options: [
          { value: "CPF", label: "CPF" },
          { value: "CNPJ", label: "CNPJ" },
          { value: "EMAIL", label: "E-mail" },
          { value: "TELEFONE", label: "Telefone" },
          { value: "ALEATORIA", label: "Aleatória" },
        ],
      },
      { name: "pixKey", label: "Chave Pix" },
    ]);
    if (!values) return;
    this.participantsApi.addRosterParticipant({ ...values, cpf: this.cpfDigits(values.cpf) })
      .subscribe({
        next: (result) => {
          const previous = this.participantRoster.find(
            (participant) => participant.id === result.participant.id,
          );
          this.participantRoster = [
            ...this.participantRoster.filter(
              (participant) => participant.id !== result.participant.id,
            ),
            {
              ...previous,
              ...result.participant,
              participations: previous?.participations || [],
            },
          ].sort((first, second) =>
            String(first.name).localeCompare(String(second.name), "pt-BR"),
          );
          this.successAlert(
            "Participante adicionado",
            result.createdAccount
              ? `${result.participant.name} está disponível para os eventos. O acesso ao sistema só será liberado se for designado assistente da coordenação.`
              : `${result.participant.name} está disponível para os eventos.`,
          );
        },
        error: (e) =>
          this.showError(e, "Não foi possível adicionar o participante à lista."),
      });
  }
  loadNotifications(event: any = this.selected) {
    if (!event?.id) return;
    this.eventsApi.loadNotifications(event.id)
      .subscribe({
        next: (rows) => {
          for (const p of event.participations || []) {
            p.credentialsDeliveryFailed = rows.some(
              (n: any) =>
                n.userId === p.userId &&
                n.type === "CREDENTIALS" &&
                n.status === "FAILED",
            );
            p.paymentNotificationFailed = rows.some(
              (n: any) =>
                p.paymentDone &&
                n.userId === p.userId &&
                n.type === "PAYMENT" &&
                n.status === "FAILED",
            );
          }
        },
        error: () => {},
      });
  }
  loadMailbags() {
    if (!this.selected) return;
    this.operationsApi.loadMailbags(this.selected.id)
      .subscribe({
        next: (bags) => {
          this.selected.mailbags = bags.map((b) => {
            const open = b.checks.find((c: any) => c.stage === "ABERTURA");
            return {
              ...b,
              closeDraft: {
                sealId: open?.sealId || "",
                sealStatus: open?.sealStatus || "INTEGRO",
                observation: "",
                occurrence: "",
                photoData: "",
                visualConfirmed: false,
              },
            };
          });
        },
        error: (e) =>
          this.showError(e, "Não foi possível carregar os malotes."),
      });
  }
  isAssistant(p: any) {
    return (this.selected?.assistants || []).some(
      (a: any) => a.userId === p.userId,
    );
  }
  assistantFloorLabel(assistant: any) {
    if (assistant?.allFloors) return "Todos os andares";
    const assignedFloors = Array.isArray(assistant?.floors) && assistant.floors.length
      ? assistant.floors
      : assistant?.floor
        ? [assistant.floor]
        : [];
    if (assignedFloors.length)
      return assignedFloors
        .map((floor: any) => {
          const venue =
            typeof floor.venue === "string" ? floor.venue : floor.venue?.name;
          const building =
            typeof floor.building === "string"
              ? floor.building
              : floor.building?.name;
          return [venue, building || "Sem prédio", floor.name]
            .filter(Boolean)
            .join(" · ");
        })
        .join("; ");
    return "Andar não definido";
  }
  beginAssignment(p: any) {
    this.selectedAssignmentUserId = p.userId;
    this.assignmentDrafts[p.userId] = {
      spaceId: this.participantSpaceIdFor(p) || "",
      functionId: this.activeFunctions[0]?.id || "",
      arrivalTime: "",
    };
  }
  unassignOnPointerDown(event: PointerEvent, assignment: any) {
    if (!event.isPrimary || event.button !== 0) return;
    event.stopPropagation();
    this.unassignSpaceAssignment(assignment);
  }
  unassignOnClick(event: MouseEvent, assignment: any) {
    event.stopPropagation();
    if (event.detail === 0) this.unassignSpaceAssignment(assignment);
  }
  unassignSpaceAssignment(assignment: any) {
    const assignmentId = String(assignment?.assignmentId || "");
    const userId = String(assignment?.userId || assignment?.user?.id || "");
    if (!this.selected?.id || (!assignmentId && !userId)) {
      this.showError(null, "Não foi possível identificar a alocação deste ambiente. Atualize a tela e tente novamente.");
      return;
    }
    if (this.unassigningAssignmentId) return;
    this.unassigningAssignmentId = assignmentId || userId;
    const eventId = this.selected.id;
    const participation = this.selected.participations?.find(
      (entry: any) => entry.id === assignment.participationId || entry.userId === userId,
    );
    const previousAssignments = participation?.assignments || [];
    if (participation) {
      participation.assignments = assignmentId
        ? previousAssignments.filter((entry: any) => entry.id !== assignmentId)
        : [];
    }
    const request = assignmentId
      ? this.operationsApi.unassignSpaceAssignment(eventId, assignmentId)
      : this.operationsApi.removeParticipantAssignment(eventId, userId);
    request.subscribe({
        next: () => {
          this.unassigningAssignmentId = null;
          this.refreshSelectedEvent();
          void Swal.fire({
            toast: true,
            position: "top-end",
            icon: "success",
            title: `${assignment.name || "Membro da equipe"} desalocado`,
            text: "A alocação foi removida e a tela foi atualizada.",
            showConfirmButton: false,
            timer: 2200,
            timerProgressBar: true,
          });
        },
        error: (error) => {
          this.unassigningAssignmentId = null;
          if (participation) participation.assignments = previousAssignments;
          this.refreshSelectedEvent();
          this.showError(error, "Não foi possível desalocar o membro da equipe deste ambiente.");
        },
      });
  }
  readonly checklistSaving = new Set<string>();
  successAlert(title: string, text: string) {
    this.feedback.success(title, text);
  }
  showError(error: any, fallback: string) {
    const message = error?.error?.message || fallback;
    if (error?.status === 401) {
      const sessionMessage =
        "Sua sessão expirou ou não é mais válida. Entre novamente.";
      this.logout();
      this.error = sessionMessage;
      this.feedback.error("Sessão encerrada", sessionMessage);
      return;
    }
    if (error?.status === 403 && String(message).includes("Defina o e-mail de acesso")) {
      this.logout();
      this.error = "Entre novamente para concluir a troca obrigatória das credenciais.";
      return;
    }
    if (error?.status === 403 && this.user?.role === "COORDENADOR" && String(message).includes("Mensalidade pendente")) {
      this.subscriptionBlocked = true;
      this.activeSection = "profile";
      this.selected = null;
      localStorage.removeItem("selectedEventId");
    }
    this.feedback.error(
      "Não foi possível concluir",
      Array.isArray(message) ? message.join(", ") : message,
    );
  }
}
