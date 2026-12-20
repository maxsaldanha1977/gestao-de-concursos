import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { countries, findCountries, phoneValue, splitPhone, whatsappDigits } from "../src/app/shared/phone-country.ts";

test("países têm bandeira e busca por nome sem acento, sigla e DDI", () => {
  assert.ok(countries.length > 200);
  for (const c of countries) {
    assert.match(c.code, /^\d{1,3}$/);
    if (c.flag) assert.ok(existsSync("node_modules/flag-icons/flags/4x3/" + c.iso.toLowerCase() + ".svg"));
    else assert.ok(c.emoji);
  }
  assert.ok(findCountries("mexico").some(c => c.iso === "MX"));
  assert.ok(findCountries("pt").some(c => c.name === "Portugal"));
  assert.deepEqual(findCountries("+351").map(c => c.iso), ["PT"]);
});

test("a bandeira respeita o DDI e o número original da API permanece intacto", () => {
  for (const [value, iso, national] of [
    ["21999991234", "BR", "21999991234"],
    ["55999991234", "BR", "55999991234"],
    ["5521999991234", "BR", "21999991234"],
    ["+351912345678", "PT", "912345678"],
    ["+14165552671", "CA", "4165552671"],
    ["+12125552671", "US", "2125552671"],
    ["+442079460018", "GB", "2079460018"],
  ]) {
    const phone = splitPhone(value);
    assert.equal(phone.country.iso, iso);
    assert.equal(phone.national, national);
    assert.equal(phoneValue(phone.country, national, false, phone.international), value);
  }
});

test("WhatsApp recebe dígitos internacionais e chave Pix por telefone continua numérica", () => {
  assert.equal(whatsappDigits("21999991234"), "5521999991234");
  assert.equal(whatsappDigits("+351 912345678"), "351912345678");
  assert.equal(whatsappDigits(""), "");
  assert.equal(phoneValue(splitPhone("+351").country, "912345678", true, true), "351912345678");
  assert.equal(phoneValue(splitPhone("+351").country, "", false, true), "");
});

test("Brasil é o padrão para campos vazios e números nacionais antigos", () => {
  assert.equal(findCountries("")[0].iso, "BR");
  for (const value of ["", "011 3456-7890", "011 91234-5678", "(55) 91234-5678"]) {
    const { country } = splitPhone(value);
    assert.equal(country.iso, "BR");
    assert.equal(country.code, "55");
  }
  assert.equal(whatsappDigits("011 91234-5678"), "5511912345678");
  assert.equal(whatsappDigits("5511912345678"), "5511912345678");
});
