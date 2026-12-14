const { normalizeWhatsApp } = require("../dist/utils/phone");

test.each([
  ["(21) 99999-9999", "5521999999999"],
  ["+55 (21) 99999-9999", "5521999999999"],
  ["5521999999999", "5521999999999"],
  ["(55) 99999-9999", "5555999999999"],
  ["2133334444", "552133334444"],
  ["+1 212 555 0100", "+12125550100"],
  ["", null],
  [null, null],
])("normaliza WhatsApp %s sem duplicar o DDI", (input, expected) => {
  expect(normalizeWhatsApp(input)).toBe(expected);
  expect(normalizeWhatsApp(expected)).toBe(expected);
});

test("rejeita número incompleto", () => {
  expect(() => normalizeWhatsApp("99999-9999")).toThrow("DDD");
});
