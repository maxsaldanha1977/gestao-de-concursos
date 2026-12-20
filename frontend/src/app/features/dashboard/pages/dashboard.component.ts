import { DialCodeComponent } from "../../../shared/components/dial-code.component";
import { InputMaskDirective } from "../../../shared/input-mask.directive";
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

  private get todayKey() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  get personalEvents() {
    return this.app.sortEventsByDate(this.app.personal?.events || []);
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
