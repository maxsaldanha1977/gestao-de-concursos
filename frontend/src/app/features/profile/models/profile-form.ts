import { FormControl, FormGroup, Validators } from "@angular/forms";

const pixValidators = {
  CPF: Validators.pattern(/^\d{11}$/),
  CNPJ: Validators.pattern(/^\d{14}$/),
  EMAIL: Validators.email,
  TELEFONE: Validators.pattern(/^\d{10,13}$/),
  ALEATORIA: Validators.pattern(/^[a-f0-9-]{32,36}$/i),
};

export function createProfileForm() {
  const pixKeyType = new FormControl("", { nonNullable: true });
  const pixKey = new FormControl("", { nonNullable: true });
  pixKeyType.valueChanges.subscribe(type => {
    const validate = pixValidators[type as keyof typeof pixValidators];
    if (validate) {
      pixKey.enable({ emitEvent: false });
      pixKey.setValidators([Validators.required, validate]);
    } else {
      pixKey.reset("", { emitEvent: false });
      pixKey.clearValidators();
      pixKey.disable({ emitEvent: false });
    }
    pixKey.updateValueAndValidity({ emitEvent: false });
  });
  return new FormGroup({
    name: new FormControl("", { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/)] }),
    phone: new FormControl("", { nonNullable: true, validators: [Validators.required, Validators.pattern(/^(?:\+55|55)?[1-9]\d{9,10}$|^\+[1-9]\d{9,14}$/)] }),
    pixKeyType,
    pixKey,
  });
}

export function createCredentialsForm(master = false) {
  const password = new FormControl("", {
    nonNullable: true,
    validators: [
      ...(master ? [] : [Validators.required]),
      Validators.minLength(master ? 12 : 8),
      Validators.pattern(/\S/),
      control => new TextEncoder().encode(control.value).length > 72 ? { tooLong: true } : null,
    ],
  });
  return new FormGroup({
    name: new FormControl("", { nonNullable: true, validators: master ? [Validators.required, Validators.pattern(/.*\S.*\S.*/)] : [] }),
    email: new FormControl("", { nonNullable: true, validators: master ? [Validators.required, Validators.email] : [] }),
    currentPassword: new FormControl("", { nonNullable: true, validators: [Validators.required, Validators.minLength(8)] }),
    password,
    confirmation: new FormControl("", { nonNullable: true, validators: master ? [] : [Validators.required] }),
  }, { validators: group => group.get("confirmation")?.value === password.value ? null : { mismatch: true } });
}
