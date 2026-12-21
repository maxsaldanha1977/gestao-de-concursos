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
    ...participantControls(),
    pixKeyType,
    pixKey,
  });
}

export function participantControls() {
  return {
    name: new FormControl("", { nonNullable: true, validators: [Validators.required, Validators.pattern(/.*\S.*\S.*/), Validators.maxLength(120)] }),
    cpf: new FormControl("", { nonNullable: true, validators: [Validators.required, control => validCpf(control.value) ? null : { cpf: true }] }),
    email: new FormControl("", { nonNullable: true, validators: [Validators.required, Validators.email, Validators.pattern(patterns["EMAIL"]), Validators.maxLength(254)] }),
    phone: new FormControl("", { nonNullable: true, validators: [Validators.required, Validators.pattern(/^(?:55)?[1-9]\d{9,10}$|^\+[1-9]\d{9,14}$/)] }),
  };
}

function validCpf(cpf: string) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  for (const end of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < end; i++) sum += Number(cpf[i]) * (end + 1 - i);
    if ((sum * 10 % 11) % 10 !== Number(cpf[end])) return false;
  }
  return true;
}
