import { InputMaskDirective } from "../../../shared/input-mask.directive";
import Swal from "sweetalert2";
import { ProfileService } from "../services/profile.service";
import { AdministrationService } from "../../administration/services/administration.service";
import { Component, inject } from "@angular/core";
import { WorkspaceViewModel } from "../../../core/layout/workspace.viewmodel";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatCardModule } from "@angular/material/card";
import { MatIconModule } from "@angular/material/icon";
import { MatTooltipModule } from "@angular/material/tooltip";
import { WhatsAppSettingsComponent } from "../../whatsapp/components/whatsapp-settings.component";
import { MatExpansionModule } from "@angular/material/expansion";
import { WhatsappIconComponent } from "../../../shared/components/whatsapp-icon.component";

@Component({
  selector: "app-profile",
  standalone: true,
  imports: [
    InputMaskDirective,
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    MatTooltipModule,
    MatExpansionModule,
    WhatsAppSettingsComponent,
    WhatsappIconComponent,
  ],
  styleUrl: "./profile.component.scss",
  templateUrl: "./profile.component.html",
})
export class ProfileComponent {
  readonly app = inject(WorkspaceViewModel);
  private readonly profileApi = inject(ProfileService);
  private readonly administrationApi = inject(AdministrationService);

  async requestCoordinatorDeletion() {
    const isCoordinator = this.app.user?.role === "COORDENADOR";
    const result = await Swal.fire({ icon: "warning", title: isCoordinator ? "Solicitar exclusão da conta?" : "Solicitar exclusão dos seus dados?", text: isCoordinator ? "A solicitação será enviada ao administrador master para análise e processamento." : "A solicitação ficará visível ao coordenador dos seus eventos para processamento.", showCancelButton: true, confirmButtonText: "Enviar solicitação", cancelButtonText: "Cancelar" });
    if (!result.isConfirmed) return;
    this.profileApi.requestCoordinatorDeletion({}).subscribe({ next: (response) => { if (this.app.profile) this.app.profile.deletionRequestedAt = response.requestedAt; this.app.successAlert("Solicitação enviada", isCoordinator ? "O administrador master recebeu o pedido de exclusão dos dados." : "O pedido está visível ao coordenador dos seus eventos."); }, error: (e) => this.app.showError(e, "Não foi possível enviar a solicitação.") });
  }

  saveParticipantRegistrationLinks() {
    this.profileApi.saveParticipantRegistrationLinks({
          participantRegistrationFormUrl:
            this.app.profileDraft.participantRegistrationFormUrl.trim(),
          participantRegistrationSheetUrl:
            this.app.profileDraft.participantRegistrationSheetUrl.trim(),
          participantRegistrationFormEditUrl:
            this.app.profileDraft.participantRegistrationFormEditUrl.trim(),
        })
      .subscribe({
        next: (links) => {
          this.app.profile = { ...this.app.profile, ...links };
          this.app.profileDraft = { ...this.app.profileDraft, ...links };
          this.app.successAlert(
            "Links salvos",
            "Os links do formulário e da planilha foram atualizados. Agora conecte sua conta Google para ativar a sincronização.",
          );
        },
        error: (e) =>
          this.app.showError(e, "Não foi possível salvar os links do Google Forms."),
      });
  }

  connectGoogleForms() {
    if (this.app.googleFormsConnecting) return;
    const popup = window.open(
      "about:blank",
      "googleFormsOAuth",
      "popup,width=620,height=760",
    );
    if (!popup) {
      this.app.showError(
        null,
        "Permita a abertura de janelas pop-up para conectar a conta Google.",
      );
      return;
    }
    this.app.googleFormsPopup = popup;
    this.app.googleFormsConnecting = true;
    this.profileApi.connectGoogleForms({})
      .subscribe({
        next: ({ authorizationUrl }) => {
          this.app.googleFormsConnecting = false;
          if (!authorizationUrl) {
            this.app.googleFormsPopup?.close();
            this.app.googleFormsPopup = null;
            this.app.showError(null, "O servidor não retornou o endereço de autorização Google.");
            return;
          }
          if (!this.app.googleFormsPopup || this.app.googleFormsPopup.closed) {
            this.app.googleFormsPopup = null;
            this.app.showError(null, "A janela de conexão foi fechada antes de iniciar a autorização.");
            return;
          }
          this.app.googleFormsPopup.location.href = authorizationUrl;
        },
        error: (e) => {
          this.app.googleFormsConnecting = false;
          this.app.googleFormsPopup?.close();
          this.app.googleFormsPopup = null;
          this.app.showError(
            e,
            "Não foi possível iniciar a conexão. Salve o link de edição do formulário e confirme a configuração OAuth com o administrador.",
          );
        },
      });
  }

  participantRegistrationInviteMessage(): string {
    const formUrl = String(
      this.app.profile?.participantRegistrationFormUrl || "",
    ).trim();
    if (!formUrl) return "";
    const coordinatorName = String(this.app.profile?.name || "Coordenação").trim();
    return [
      `Olá! ${coordinatorName} convida você a fazer seu pré-cadastro como participante. Preencha este formulário:`,
      formUrl,
      "",
      "Confira seus dados antes de enviar.",
      "Após o envio, sua solicitação será analisada. Se aprovada, as orientações de acesso serão enviadas para o e-mail cadastrado.",
    ].join("\n");
  }

  shareParticipantRegistrationInvite() {
    const message = this.participantRegistrationInviteMessage();
    if (!message) {
      this.app.showError(null, "Salve o link do formulário antes de gerar o convite.");
      return;
    }
    window.open(
      `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  async copyParticipantRegistrationInvite() {
    const message = this.participantRegistrationInviteMessage();
    if (!message) {
      this.app.showError(null, "Salve o link do formulário antes de copiar o convite.");
      return;
    }
    try {
      await navigator.clipboard.writeText(message);
      this.app.successAlert(
        "Convite copiado",
        "A mensagem está pronta para ser colada no WhatsApp.",
      );
    } catch {
      this.app.showError(
        null,
        "Não foi possível copiar o convite neste navegador.",
      );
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
