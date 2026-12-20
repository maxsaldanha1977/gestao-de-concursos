import { test } from "node:test";
import assert from "node:assert/strict";
import "@angular/compiler";
import { createCredentialsForm, createProfileForm } from "../src/app/features/profile/models/profile-form.ts";

test("o perfil aceita dados sem Pix e exige chave válida para o tipo escolhido", () => {
  const form = createProfileForm();
  form.reset({ name: "Ana", phone: "5521999998888", pixKeyType: "", pixKey: "" });
  assert.ok(form.valid);
  assert.ok(form.controls.pixKey.disabled);
  for (const [type, key] of [
    ["EMAIL", "ana@example.org"], ["CPF", "52998224725"], ["TELEFONE", "21999998888"],
    ["CNPJ", "12345678000100"], ["ALEATORIA", "12345678-1234-1234-1234-123456789abc"],
  ]) {
    form.controls.pixKeyType.setValue(type);
    form.controls.pixKey.setValue("1");
    assert.ok(form.invalid);
    form.controls.pixKey.setValue(key);
    assert.ok(form.valid);
  }
  form.controls.pixKeyType.setValue("");
  assert.equal(form.getRawValue().pixKey, "");
  form.controls.name.setValue("  ");
  assert.ok(form.invalid);
});

test("alteração da senha exige senha atual, nova senha e confirmação iguais nos perfis de equipe", () => {
  const form = createCredentialsForm();
  form.reset({ currentPassword: "senha-atual", password: "nova-senha" });
  assert.ok(form.invalid);
  form.controls.confirmation.setValue("nova-senha");
  assert.ok(form.valid);
  form.controls.currentPassword.reset();
  assert.ok(form.invalid);
  form.reset({ currentPassword: "senha-atual", password: "á".repeat(37), confirmation: "á".repeat(37) });
  assert.ok(form.controls.password.hasError("tooLong"));
});

test("master pode editar o perfil mantendo a senha ou confirmar uma nova com 12 caracteres", () => {
  const form = createCredentialsForm(true);
  form.reset({ name: "Ana", email: "ana@example.org", currentPassword: "senha-atual" });
  assert.ok(form.valid);
  form.patchValue({ password: "senha-curta", confirmation: "senha-curta" });
  assert.ok(form.invalid);
  form.patchValue({ password: "senha-pessoal" });
  assert.ok(form.hasError("mismatch"));
  form.patchValue({ confirmation: "senha-pessoal" });
  assert.ok(form.valid);
});
