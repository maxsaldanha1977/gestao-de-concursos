const { validateSync } = require("class-validator");
const { CoordinatorParticipantDto, ParticipantSignupDto } = require("../dist/models/participants.dto");
const { UpdateEventParticipantDto } = require("../dist/models/team.dto");
const { normalizeParticipantCpf } = require("../dist/utils/participant");
const { requireWhatsApp } = require("../dist/utils/phone");

for (const Model of [CoordinatorParticipantDto, ParticipantSignupDto, UpdateEventParticipantDto]) {
  test(Model.name + " exige os quatro campos de identificação e contato", () => {
    const data = Object.assign(new Model(), {
      name: "Ana", email: "ana@example.org", cpf: "52998224725", phone: "21999998888",
      coordinator: "coord@example.org", password: "teste1234", spaceId: "", functionId: "",
    });
    expect(validateSync(data)).toHaveLength(0);
    for (const field of ["name", "email", "cpf", "phone"]) {
      for (const value of [undefined, "", "   "]) {
        const invalid = Object.assign(new Model(), data, { [field]: value });
        expect(validateSync(invalid).map(error => error.property)).toContain(field);
      }
    }
  });
}

test("CPF e WhatsApp precisam ser válidos antes da gravação", () => {
  expect(normalizeParticipantCpf("529.982.247-25")).toBe("52998224725");
  expect(requireWhatsApp("(21) 99999-8888")).toBe("5521999998888");
  for (const value of ["", "   ", "123"]) {
    expect(() => normalizeParticipantCpf(value)).toThrow();
    expect(() => requireWhatsApp(value)).toThrow();
  }
});
