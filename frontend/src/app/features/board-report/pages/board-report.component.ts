import { Component, inject } from "@angular/core";
import { WorkspaceViewModel } from "../../../core/layout/workspace.viewmodel";
import { CommonModule } from "@angular/common";
import { MatIconModule } from "@angular/material/icon";
import { MatProgressSpinnerModule } from "@angular/material/progress-spinner";
import { MatExpansionModule } from "@angular/material/expansion";

@Component({
  selector: "app-board-report",
  standalone: true,
  imports: [
    CommonModule,
    MatIconModule,
    MatExpansionModule,
    MatProgressSpinnerModule,
  ],
  styleUrl: "./board-report.component.scss",
  templateUrl: "./board-report.component.html",
})
export class BoardReportComponent {
  readonly app = inject(WorkspaceViewModel);
}
