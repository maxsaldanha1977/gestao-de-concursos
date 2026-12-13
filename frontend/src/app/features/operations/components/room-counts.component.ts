import { Component, computed, inject, input } from "@angular/core";
import { WorkspaceViewModel } from "../../../core/layout/workspace.viewmodel";
import { CountVenue, roomReport } from "../models/room-counts";

@Component({
  selector: "app-room-counts",
  standalone: true,
  templateUrl: "./room-counts.component.html",
  styleUrl: "./room-counts.component.scss",
})
export class RoomCountsComponent {
  readonly app = inject(WorkspaceViewModel);
  readonly venues = input.required<CountVenue[]>();
  readonly report = computed(() => roomReport(this.venues()));
}
