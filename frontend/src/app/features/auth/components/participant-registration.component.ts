import { DialCodeComponent } from "../../../shared/components/dial-code.component";
import { MatIconModule } from "@angular/material/icon";
import { MatSlideToggleModule } from "@angular/material/slide-toggle";
import { Component, inject, input, output, signal } from "@angular/core";
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";
import { ErrorStateMatcher } from "@angular/material/core";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { firstValueFrom } from "rxjs";
import { InputMaskDirective } from "../../../shared/input-mask.directive";
import { PrivacyLinkDirective } from "./privacy-link.directive";
import { AuthService } from "../services/auth.service";

@Component({
  selector: "app-participant-registration",
  imports: [DialCodeComponent, MatIconModule, PrivacyLinkDirective, MatSlideToggleModule, ReactiveFormsModule, MatFormFieldModule, MatInputModule, InputMaskDirective],
  templateUrl: "./participant-registration.component.html",
  styleUrl: "./registration.scss",
})
export class ParticipantRegistrationComponent {
  private readonly api = inject(AuthService);
  readonly coordinatorId = input("");
  readonly initialEmail = input("");
  readonly back = output<string>();
  readonly busy = signal(false);
  readonly error = signal("");
  readonly confirmation = signal("");
  readonly immediate: ErrorStateMatcher = { isErrorState: control => !!control?.invalid };
  readonly form = inject(FormBuilder).nonNullable.group({
    name: ["", [Validators.required, Validators.pattern(/.*\S.*\S.*/), Validators.maxLength(120)]],
    email: ["", [Validators.required, Validators.email, Validators.maxLength(254)]],
    cpf: ["", [Validators.required, Validators.pattern(/^\d{11}$/)]],
    phone: ["", [Validators.required, Validators.pattern(/^\+?[1-9]\d{9,14}$/)]],
    password: ["", [Validators.required, Validators.minLength(8), Validators.pattern(/\S/),
      (control: AbstractControl) => new TextEncoder().encode(control.value).length > 72 ? { tooLong: true } : null]],
    confirmation: ["", Validators.required],
    coordinator: ["", [Validators.required, Validators.email, Validators.maxLength(254)]],
  }, { validators: group => group.get("password")?.value === group.get("confirmation")?.value
    ? null : { mismatch: true } });
  visible = false;
  readonly confirmMatcher: ErrorStateMatcher = {
    isErrorState: control => !!control?.invalid || this.form.hasError("mismatch"),
  };

  ngOnInit() {
    this.form.controls.email.valueChanges.subscribe(() => {
      this.form.controls.password.reset();
      this.form.controls.confirmation.reset();
      this.error.set("");
    });
    this.form.controls.email.setValue(this.initialEmail().trim());
    if (this.coordinatorId()) {
      this.form.controls.coordinator.setValue(this.coordinatorId());
      this.form.controls.coordinator.disable();
    }
  }

  async submit() {
    if (this.form.invalid || this.busy()) return;
    this.error.set("");
    this.busy.set(true);
    try {
      const { confirmation, ...data } = this.form.getRawValue();
      const result = await firstValueFrom(this.api.registerParticipant(data));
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
