import { test } from "node:test";
import assert from "node:assert/strict";
import { formatValue, maskInput, rawValue } from "../src/app/shared/input-mask.ts";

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
