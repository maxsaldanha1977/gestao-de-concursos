import { DialCodeComponent } from "../../../shared/components/dial-code.component";
import { AuthService } from "../../auth/services/auth.service";

import { CoordinatorApprovalsComponent } from "../../administration/components/coordinator-approvals.component";
import { InputMaskDirective } from "../../../shared/input-mask.directive";
import Swal from "sweetalert2";
import { ProfileService } from "../services/profile.service";
import { AdministrationService } from "../../administration/services/administration.service";
import { Component, inject, signal } from "@angular/core";
import { WorkspaceViewModel } from "../../../core/layout/workspace.viewmodel";
import { CommonModule } from "@angular/common";
import { ErrorStateMatcher } from "@angular/material/core";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { MatSelectModule } from "@angular/material/select";
import { createCredentialsForm } from "../models/profile-form";
import { finalize } from "rxjs";
import { ReactiveFormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatCardModule } from "@angular/material/card";
import { MatIconModule } from "@angular/material/icon";
import { MatTooltipModule } from "@angular/material/tooltip";
import { WhatsAppSettingsComponent } from "../../whatsapp/components/whatsapp-settings.component";
import { MatExpansionModule } from "@angular/material/expansion";

@Component({
  selector: "app-profile",
  standalone: true,
  imports: [DialCodeComponent,
    InputMaskDirective,
    CoordinatorApprovalsComponent,
    CommonModule,
    ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    MatTooltipModule,
    MatExpansionModule,
    WhatsAppSettingsComponent,
  ],
  styleUrl: "./profile.component.scss",
  templateUrl: "./profile.component.html",
})
export class ProfileComponent {
  readonly app = inject(WorkspaceViewModel);
  readonly immediate: ErrorStateMatcher = { isErrorState: control => !!control?.invalid };
  private readonly profileApi = inject(ProfileService);
  private readonly administrationApi = inject(AdministrationService);

  private readonly auth = inject(AuthService);
  readonly changingPassword = signal(false);
  readonly master = this.app.user?.role === "MASTER";
  readonly credentials = this.master ? this.app.masterCredentials : createCredentialsForm();
  readonly visible = new Set<string>();
  readonly confirmationMatcher: ErrorStateMatcher = {
    isErrorState: control => !!control?.invalid || this.credentials.hasError("mismatch"),
  };

  toggleVisibility(field: string) {
    if (this.visible.has(field)) this.visible.delete(field);
    else this.visible.add(field);
  }

  saveCredentials() {
    if (!this.credentials.valid || this.changingPassword()) return;
    this.changingPassword.set(true);
    if (this.master) return this.updateMasterCredentials();
    const { currentPassword, password } = this.credentials.getRawValue();
    this.auth.changePassword({ currentPassword, password })
      .subscribe({
        next: ({ accessToken }) => {
          this.app.token = accessToken;
          localStorage.setItem("token", accessToken);
          this.credentials.reset();
          this.visible.clear();
          this.app.password = "";
          this.changingPassword.set(false);
          this.app.successAlert("Senha alterada", "Use a nova senha no próximo acesso.");
        },
        error: (error) => {
          this.changingPassword.set(false);
          this.app.showError(error, "Não foi possível alterar a senha.");
        },
      });
  }

  async requestCoordinatorDeletion() {
    const isCoordinator = this.app.user?.role === "COORDENADOR";
    const result = await Swal.fire({ icon: "warning", title: isCoordinator ? "Solicitar exclusão da conta?" : "Solicitar exclusão dos seus dados?", text: isCoordinator ? "A solicitação será enviada ao administrador master para análise e processamento." : "A solicitação ficará visível ao coordenador dos seus eventos para processamento.", showCancelButton: true, confirmButtonText: "Enviar solicitação", cancelButtonText: "Cancelar" });
    if (!result.isConfirmed) return;
    this.profileApi.requestCoordinatorDeletion({}).subscribe({ next: (response) => { if (this.app.profile) this.app.profile.deletionRequestedAt = response.requestedAt; this.app.successAlert("Solicitação enviada", isCoordinator ? "O administrador master recebeu o pedido de exclusão dos dados." : "O pedido está visível ao coordenador dos seus eventos."); }, error: (e) => this.app.showError(e, "Não foi possível enviar a solicitação.") });
  }

  async copyRegistrationLink() {
    try {
      await navigator.clipboard.writeText(this.app.participantRegistrationUrl);
      this.app.successAlert("Link copiado", "Compartilhe o link com os participantes.");
    } catch {
      this.app.showError(null, "Selecione e copie o link de cadastro exibido no perfil.");
    }
  }

  private updateMasterCredentials() {
    const { name, email, currentPassword, password } = this.credentials.getRawValue();
    const passwordChanged = !!password;
    this.administrationApi.updateMasterCredentials({
      name: name.trim(), email: email.trim().toLowerCase(), currentPassword,
      ...(passwordChanged ? { password } : {}),
    }).pipe(finalize(() => this.changingPassword.set(false))).subscribe({
      next: (result) => {
        this.app.token = result.accessToken;
        this.app.user = result.user;
        this.app.profile = { ...this.app.profile, name: result.user.name, email: result.user.email };
        this.app.email = result.user.email;
        this.credentials.reset({ name: result.user.name, email: result.user.email });
        this.visible.clear();
        localStorage.setItem("token", this.app.token);
        localStorage.setItem("user", JSON.stringify(this.app.user));
        this.app.loadOwnProfile();
        this.app.successAlert("Perfil atualizado", passwordChanged ? "As alterações do perfil master foram salvas, incluindo a nova senha." : "O nome e/ou e-mail de acesso master foram atualizados.");
      },
      error: (e) => this.app.showError(e, "Não foi possível atualizar as credenciais master."),
    });
  }

  async copyPix() {
    if (!this.app.profile?.pixKey) return;
    try {
      await navigator.clipboard.writeText(this.app.profile.pixKey);
      this.app.successAlert(
        "Chave copiada",
        "A chave Pix foi copiada para a área de transferência.",
      );
    } catch {
      this.app.showError(
        null,
        "Não foi possível copiar a chave Pix neste navegador.",
      );
    }
  }
}
