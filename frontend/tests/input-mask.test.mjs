import { test } from "node:test";
import assert from "node:assert/strict";
import { formatValue, maskInput, rawValue, setDocumentLimit } from "../src/app/shared/input-mask.ts";

for (const [type, raw, display] of [
  ["CPF", "01234567890", "012.345.678-90"],
  ["CNPJ", "01234567000189", "01.234.567/0001-89"],
  ["PHONE", "2133332222", "(21) 3333-2222"],
  ["PHONE", "21999991234", "(21) 99999-1234"],
  ["PHONE", "+12125551234", "+12125551234"],
  ["TELEFONE", "5521999991234", "+55 (21) 99999-1234"],
  ["DATE", "01092026", "01/09/2026"],
  ["EMAIL", "a.b+pix@example.org", "a.b+pix@example.org"],
  ["ALEATORIA", "01234567-1234-1234-abcd-123456789abc", "01234567-1234-1234-abcd-123456789abc"],
  ["MONEY", "1234.56", "1.234,56"],
]) {
  test(type + " " + display, () => {
    assert.equal(formatValue(raw, type), display);
    assert.equal(rawValue(display, type), raw);
    const input = { value: "", setSelectionRange() {} };
    let result;
    for (const char of raw) {
      input.value += char;
      result = maskInput(input, type);
    }
    assert.equal(result, raw);
    input.value = display;
    assert.equal(maskInput(input, type), raw);
  });
}

test("colagem de data ISO e valor em reais", () => {
  assert.equal(rawValue("2026-09-01", "DATE"), "01092026");
  assert.equal(rawValue("R$ 1.234,05", "MONEY"), "1234.05");
});

for (const [mask, digits, expected] of [
  ["CPF", "01234567890", "012.345.678-90"],
  ["CNPJ", "01234567000189", "01.234.567/0001-89"],
  ["PHONE", "21999991234", "(21) 99999-1234"],
  ["PHONE", "+5521999991234", "+55 (21) 99999-1234"],
  ["PHONE", "+123456789012345", "+123456789012345"],
  ["TELEFONE", "21999991234", "(21) 99999-1234"],
  ["TELEFONE", "5521999991234", "+55 (21) 99999-1234"],
]) {
  test(mask + " limita digitação e colagem em " + expected, () => {
    const input = { value: "", setSelectionRange() {} };
    for (const char of digits + "987") {
      input.value += char;
      maskInput(input, mask);
    }
    assert.equal(input.value, expected);
    for (const pasted of [digits, expected]) {
      input.value = pasted + "987";
      assert.equal(maskInput(input, mask), rawValue(expected, mask));
      assert.equal(input.value, expected);
    }
  });
}

test("Pix ajusta o limite do documento e libera a chave de e-mail", () => {
  const input = { removeAttribute(name) { assert.equal(name, "maxlength"); this.maxLength = -1; } };
  setDocumentLimit(input, "CPF");
  assert.equal(input.maxLength, 14);
  setDocumentLimit(input, "CNPJ");
  assert.equal(input.maxLength, 18);
  setDocumentLimit(input, "EMAIL");
  assert.equal(input.maxLength, -1);
});

test("DDD 55 digitado com máscara local mantém os onze dígitos", () => {
  const input = { value: "(55) 99999-12345", setSelectionRange() {} };
  assert.equal(maskInput(input, "PHONE"), "55999991234");
});
