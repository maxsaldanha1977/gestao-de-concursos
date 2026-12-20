const { ProfileService } = require("../dist/services/profile.service");

test("perfil do coordenador não consulta, grava nem devolve dados Pix", async () => {
  const actor = { sub: "coord", role: "COORDENADOR" };
  const contact = { name: "Ana", phone: "21999998888" };
  const user = {
    findUniqueOrThrow: jest.fn().mockResolvedValue(contact),
    update: jest.fn().mockResolvedValue(contact),
  };
  const service = new ProfileService({ user });
  await service.read(actor);
  await service.update(actor, contact);
  const { data, select } = user.update.mock.calls[0][0];
  expect(data.phone).toBe("5521999998888");
  for (const fields of [user.findUniqueOrThrow.mock.calls[0][0].select, select, data]) {
    expect(fields).not.toHaveProperty("pixKey");
    expect(fields).not.toHaveProperty("pixKeyType");
  }
  await expect(service.update(actor, { ...contact, pixKey: "a@example.org", pixKeyType: "EMAIL" }))
    .rejects.toThrow("Este perfil não utiliza chave Pix.");
  expect(user.update).toHaveBeenCalledTimes(1);
});
