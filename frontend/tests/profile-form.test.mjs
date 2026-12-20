import { test } from "node:test";
import assert from "node:assert/strict";
import "@angular/compiler";
import { createProfileForm } from "../src/app/features/profile/models/profile-form.ts";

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
