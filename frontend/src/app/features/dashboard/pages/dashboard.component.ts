import { DialCodeComponent } from "../../../shared/components/dial-code.component";
import { InputMaskDirective } from "../../../shared/input-mask.directive";
import { DashboardService } from "../services/dashboard.service";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { catchError, debounceTime, EMPTY, fromEvent, repeat, startWith, switchMap, timer } from "rxjs";
import { Component, inject } from "@angular/core";
import { WorkspaceViewModel } from "../../../core/layout/workspace.viewmodel";
import { CommonModule } from "@angular/common";
import { ReactiveFormsModule } from "@angular/forms";
import { MatIconModule } from "@angular/material/icon";

@Component({
  selector: "app-dashboard",
  standalone: true,
  imports: [DialCodeComponent,
    InputMaskDirective,
    CommonModule,
    ReactiveFormsModule,
    MatIconModule,
  ],
  styleUrl: "./dashboard.component.scss",
  templateUrl: "./dashboard.component.html",
})
export class DashboardComponent {
  readonly app = inject(WorkspaceViewModel);

  private readonly api = inject(DashboardService);
  coordinatorAbsences: any[] = [];
  personal: any = null;

  constructor() {
    const role = this.app.user?.role;
    if (role !== "COORDENADOR" && role !== "PARTICIPANTE") return;
    fromEvent(document, "visibilitychange").pipe(
      startWith(null),
      switchMap(() => document.hidden ? EMPTY : this.api.waitForAttendance().pipe(
        catchError(() => timer(5000)),
        repeat({ delay: 50 }),
        debounceTime(150),
        startWith(null),
        switchMap(() => (role === "COORDENADOR" ? this.api.absences() : this.api.personalEvents())
          .pipe(catchError(() => EMPTY))),
      )),
      takeUntilDestroyed(),
    ).subscribe(data => {
      if (role === "PARTICIPANTE") {
        this.personal = data;
        return;
      }
      this.coordinatorAbsences = [...data].sort((first, second) => {
        const date = (row: any) => row.date?.slice(0, 10) || "9999-12-31";
        return date(first).localeCompare(date(second)) ||
          first.event.localeCompare(second.event, "pt-BR", { sensitivity: "base" });
      });
    });
  }

  private get todayKey() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  get personalEvents() {
    return this.app.sortEventsByDate(this.personal?.events || []);
  }

  get upcomingEvents() {
    return this.app.events.filter(
      (e) => e.date && String(e.date).slice(0, 10) >= this.todayKey,
    );
  }

  get completedEvents() {
    return this.app.events.filter(
      (e) => e.date && String(e.date).slice(0, 10) < this.todayKey,
    );
  }

  get eventsWithoutDate() {
    return this.app.events.filter((e) => !e.date);
  }
}
