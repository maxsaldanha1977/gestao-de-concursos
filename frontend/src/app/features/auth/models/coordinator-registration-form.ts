import { type AbstractControl, FormBuilder, Validators } from "@angular/forms";

export function createCoordinatorRegistrationForm() {
  return new FormBuilder().nonNullable.group({
    name: ["", [Validators.required, Validators.pattern(/.*\S.*\S.*/), Validators.maxLength(120)]],
    email: ["", [Validators.required, Validators.email, Validators.pattern(/@.+\.[a-zA-Z0-9-]{2,}$/), Validators.maxLength(254)]],
    phone: ["", [Validators.required, Validators.pattern(/^(?:55)?[1-9]\d{9,10}$|^\+[1-9]\d{9,14}$/)]],
    password: ["", [Validators.required, Validators.minLength(8), Validators.pattern(/\S/),
      (control: AbstractControl) => new TextEncoder().encode(control.value).length > 72 ? { tooLong: true } : null]],
    confirmation: ["", Validators.required],
  }, { validators: group => group.get("password")?.value === group.get("confirmation")?.value
    ? null : { mismatch: true } });
}
