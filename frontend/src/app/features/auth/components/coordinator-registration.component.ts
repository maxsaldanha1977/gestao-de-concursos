import { DialCodeComponent } from "../../../shared/components/dial-code.component";
import { MatIconModule } from "@angular/material/icon";
import { MatSlideToggleModule } from "@angular/material/slide-toggle";
import { createCoordinatorRegistrationForm } from "../models/coordinator-registration-form";
import { Component, inject, input, output, signal } from "@angular/core";
import { ReactiveFormsModule } from "@angular/forms";
import { ErrorStateMatcher } from "@angular/material/core";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { firstValueFrom } from "rxjs";
import { InputMaskDirective } from "../../../shared/input-mask.directive";
import { PrivacyLinkDirective } from "./privacy-link.directive";
import { AuthService } from "../services/auth.service";

@Component({
  selector: "app-coordinator-registration",
  imports: [DialCodeComponent, MatIconModule, PrivacyLinkDirective, MatSlideToggleModule, ReactiveFormsModule, MatFormFieldModule, MatInputModule, InputMaskDirective],
  templateUrl: "./coordinator-registration.component.html",
  styleUrl: "./registration.scss",
})
export class CoordinatorRegistrationComponent {
  private readonly api = inject(AuthService);
  readonly initialEmail = input("");
  readonly back = output<string>();
  readonly busy = signal(false);
  readonly error = signal("");
  readonly confirmation = signal("");
  readonly immediate: ErrorStateMatcher = { isErrorState: control => !!control?.invalid };
  readonly form = createCoordinatorRegistrationForm();
  visible = false;
  readonly confirmMatcher: ErrorStateMatcher = {
    isErrorState: control => !!control?.invalid || this.form.hasError("mismatch"),
  };

  ngOnInit() {
    this.form.controls.email.setValue(this.initialEmail().trim());
  }

  async submit() {
    if (!this.form.valid || this.busy()) return;
    this.error.set("");
    this.busy.set(true);
    try {
      const { confirmation, ...data } = this.form.getRawValue();
      const result = await firstValueFrom(this.api.registerCoordinator({ ...data, name: data.name.trim() }));
      this.form.controls.password.reset();
      this.form.controls.confirmation.reset();
      this.confirmation.set(result.message);
    } catch (error: any) {
      const message = error.error?.message;
      this.error.set(typeof message === "string" ? message : "Não foi possível enviar a solicitação. Confira os dados e tente novamente.");
    } finally {
      this.busy.set(false);
    }
  }
}
