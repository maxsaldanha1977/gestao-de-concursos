import { test } from "node:test";
import assert from "node:assert/strict";
import "@angular/compiler";
import { createRosterForm } from "../src/app/features/participants/models/roster-form.ts";

test("edição preserva a chave Pix e exige nova chave compatível ao mudar o tipo", () => {
  const form = createRosterForm();
  const person = { name: "Ana", email: "ana@example.org", cpf: "52998224725", phone: "5521999998888",
    pixKeyType: "EMAIL", pixKey: "pix@example.org" };
  form.reset(person);
  assert.deepEqual(form.getRawValue(), person);
  assert.ok(form.valid);
  form.controls.pixKeyType.setValue("CPF");
  assert.equal(form.controls.pixKey.value, "");
  assert.ok(form.invalid);
  form.controls.pixKey.setValue(person.cpf);
  assert.ok(form.valid);
  form.controls.pixKeyType.setValue("");
  assert.ok(form.controls.pixKey.disabled);
  assert.equal(form.getRawValue().pixKey, "");
  assert.ok(form.valid);
  form.reset(person);
  assert.deepEqual(form.getRawValue(), person);
});

test("exige nome, CPF válido, e-mail e WhatsApp mesmo sem Pix", () => {
  const form = createRosterForm();
  form.reset({ name: "Ana", email: "ana@example.org" });
  assert.ok(form.invalid);
  form.controls.phone.setValue("21999998888");
  assert.ok(form.invalid);
  form.controls.cpf.setValue("52998224724");
  assert.ok(form.invalid);
  form.controls.cpf.setValue("52998224725");
  assert.ok(form.valid);
  form.controls.phone.setValue("");
  assert.ok(form.invalid);
  form.controls.phone.setValue("+14155552671");
  assert.ok(form.valid);
  form.controls.email.setValue("ana");
  assert.ok(form.invalid);
  form.controls.email.setValue("ana@example.org");
  form.controls.name.setValue("  ");
  assert.ok(form.invalid);
});
