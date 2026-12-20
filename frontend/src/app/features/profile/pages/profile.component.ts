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
import { FormsModule, ReactiveFormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatCardModule } from "@angular/material/card";
import { MatIconModule } from "@angular/material/icon";
import { MatTooltipModule } from "@angular/material/tooltip";
import { WhatsAppSettingsComponent } from "../../whatsapp/components/whatsapp-settings.component";
import { MatExpansionModule } from "@angular/material/expansion";

@Component({
  selector: "app-profile",
  standalone: true,
  imports: [
    InputMaskDirective,
    CoordinatorApprovalsComponent,
    CommonModule,
    FormsModule, ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatSelectModule,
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
  currentPassword = "";
  nextPassword = "";
  repeatedPassword = "";

  changeCoordinatorPassword() {
    if (this.changingPassword()) return;
    if (this.nextPassword !== this.repeatedPassword)
      return this.app.showError(null, "As novas senhas não conferem.");
    if (!this.nextPassword.trim() || new TextEncoder().encode(this.nextPassword).length > 72)
      return this.app.showError(null, "Informe uma senha válida de até 72 bytes.");
    this.changingPassword.set(true);
    this.auth.changePassword({ currentPassword: this.currentPassword, password: this.nextPassword })
      .subscribe({
        next: ({ accessToken }) => {
          this.app.token = accessToken;
          localStorage.setItem("token", accessToken);
          this.currentPassword = this.nextPassword = this.repeatedPassword = "";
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

  updateMasterCredentials() {
    const email = this.app.masterCredentialEmail.trim().toLowerCase();
    const name = this.app.masterCredentialName.trim();
    if (name.length < 2) { this.app.showError(null, "Informe seu nome."); return; }
    if (!this.app.masterCurrentPassword) { this.app.showError(null, "Informe sua senha atual para confirmar a alteração."); return; }
    const passwordChanged = !!this.app.newPassword;
    if (passwordChanged && this.app.newPassword.length < 12) { this.app.showError(null, "A nova senha deve ter pelo menos 12 caracteres."); return; }
    if (passwordChanged && this.app.newPassword !== this.app.confirmPassword) { this.app.showError(null, "As novas senhas não conferem."); return; }
    if (!passwordChanged && this.app.confirmPassword) { this.app.showError(null, "Informe a nova senha antes de confirmá-la."); return; }
    this.administrationApi.updateMasterCredentials({ name, currentPassword: this.app.masterCurrentPassword, email, ...(passwordChanged ? { password: this.app.newPassword } : {}) }).subscribe({
      next: (result) => {
        this.app.token = result.accessToken;
        this.app.user = result.user;
        this.app.profile = { ...this.app.profile, name: result.user.name, email: result.user.email };
        this.app.masterCredentialEmail = result.user.email;
        this.app.masterCredentialName = result.user.name;
        this.app.email = result.user.email;
        this.app.masterCurrentPassword = "";
        this.app.newPassword = "";
        this.app.confirmPassword = "";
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
