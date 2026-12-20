import { test } from "node:test";
import assert from "node:assert/strict";
import "@angular/compiler";
import { createCoordinatorRegistrationForm } from "../src/app/features/auth/models/coordinator-registration-form.ts";

test("cadastro de coordenador exige os cinco campos válidos e senhas iguais", () => {
  const form = createCoordinatorRegistrationForm();
  const data = { name: "Ana", email: "ana@example.org", phone: "21999998888", password: "senha123", confirmation: "senha123" };
  for (const control of Object.values(form.controls)) assert.ok(control.hasError("required"));
  form.setValue(data);
  assert.ok(form.valid);
  for (const [key, value] of [["name", " A "], ["email", "ana@teste"], ["phone", "2199"],
    ["password", "curta"], ["password", "        "], ["password", "á".repeat(37)], ["confirmation", "outrasenha"]]) {
    form.controls[key].setValue(value);
    if (key === "password") form.controls.confirmation.setValue(value);
    assert.ok(form.invalid, key);
    form.setValue(data);
    assert.ok(form.valid);
    form.controls[key].setValue("");
    assert.ok(form.invalid);
    form.setValue(data);
  }
});
