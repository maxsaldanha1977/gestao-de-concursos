import { InputMaskDirective } from "../../../shared/input-mask.directive";
import { Component, inject, input, output, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { firstValueFrom } from "rxjs";
import { AuthService } from "../services/auth.service";

@Component({
  selector: "app-coordinator-registration",
  imports: [FormsModule, InputMaskDirective],
  templateUrl: "./coordinator-registration.component.html",
  styles: [`
    :host { display: block; min-width: 0; }
    .password-field { margin-bottom: 0; }
    .show-password { display: flex; align-items: center; }
    .show-password input { margin: 0; }
    .muted { line-height: 1.5; }
    input { font-size: 1rem; }
  `],
})
export class CoordinatorRegistrationComponent {
  private readonly api = inject(AuthService);
  readonly initialEmail = input("");
  readonly back = output<string>();
  readonly busy = signal(false);
  readonly error = signal("");
  readonly confirmation = signal("");
  name = "";
  email = "";
  phone = "";
  password = "";
  repeat = "";
  visible = false;

  ngOnInit() {
    this.email = this.initialEmail();
  }

  async submit() {
    if (this.busy()) return;
    this.error.set("");
    if (this.name.trim().length < 2) return this.error.set("Informe seu nome completo.");
    if (this.password !== this.repeat) return this.error.set("As senhas não coincidem.");
    if (!this.password.trim() || new TextEncoder().encode(this.password).length > 72)
      return this.error.set("Informe uma senha válida de até 72 bytes.");
    this.busy.set(true);
    try {
      const result = await firstValueFrom(this.api.registerCoordinator({
        name: this.name.trim(), email: this.email.trim(), phone: this.phone.trim(), password: this.password,
      }));
      this.password = this.repeat = "";
      this.confirmation.set(result.message);
    } catch (err: any) {
      this.error.set(typeof err.error?.message === "string" ? err.error.message
        : "Não foi possível enviar o cadastro. Confira os dados e tente novamente.");
    } finally {
      this.busy.set(false);
    }
  }
}
