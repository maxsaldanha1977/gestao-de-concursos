import { FormControl, FormGroup, Validators } from "@angular/forms";

export const pixLabels: Record<string, string> = {
  CPF: "CPF", CNPJ: "CNPJ", EMAIL: "E-mail", TELEFONE: "Telefone", ALEATORIA: "Aleatória",
};
const patterns: Record<string, RegExp> = {
  CPF: /^\d{11}$/, CNPJ: /^\d{14}$/, EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  TELEFONE: /^\d{10,13}$/, ALEATORIA: /^[a-f0-9-]{32,36}$/i,
};

export function createRosterForm() {
  const pixKeyType = new FormControl("", { nonNullable: true });
  const pixKey = new FormControl({ value: "", disabled: true }, { nonNullable: true });
  pixKeyType.valueChanges.subscribe(type => {
    pixKey.reset("", { emitEvent: false });
    if (type && patterns[type]) {
      pixKey.setValidators([Validators.required, Validators.pattern(patterns[type])]);
      pixKey.enable({ emitEvent: false });
    } else {
      pixKey.clearValidators();
      pixKey.disable({ emitEvent: false });
    }
  });
  return new FormGroup({
    name: new FormControl("", { nonNullable: true, validators: [Validators.required, Validators.pattern(/.*\S.*\S.*/)] }),
    cpf: new FormControl("", { nonNullable: true, validators: Validators.pattern(/^\d{11}$/) }),
    email: new FormControl("", { nonNullable: true, validators: [Validators.required, Validators.email] }),
    phone: new FormControl("", { nonNullable: true, validators: Validators.pattern(/^(?:55)?[1-9]\d{9,10}$|^\+[1-9]\d{9,14}$/) }),
    pixKeyType,
    pixKey,
  });
}
