import { CoordinatorRegistrationComponent } from "../../features/auth/components/coordinator-registration.component";
import { Component, OnInit } from "@angular/core";
import { RouterOutlet } from "@angular/router";
import { WorkspaceViewModel } from "./workspace.viewmodel";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { MatTooltipModule } from "@angular/material/tooltip";
import { MatProgressSpinnerModule } from "@angular/material/progress-spinner";
import { ThemePreferenceComponent } from "../../shared/components/theme-preference.component";
import { EventInvitationComponent } from "../../features/invitations/pages/event-invitation.component";

@Component({
  selector: "app-layout",
  standalone: true,
  providers: [{ provide: WorkspaceViewModel, useExisting: LayoutComponent }],
  imports: [
    RouterOutlet,
    CoordinatorRegistrationComponent,
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
    ThemePreferenceComponent,
    EventInvitationComponent,
  ],
  host: { style: "display: contents" },
  styleUrl: "../../shared/styles/account.component.scss",
  templateUrl: "./layout.component.html",
})
export class LayoutComponent extends WorkspaceViewModel implements OnInit {
  registeringCoordinator = false;

  ngOnInit() {
    this.openCurrentPage();
  }
}
