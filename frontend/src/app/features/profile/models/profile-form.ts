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
