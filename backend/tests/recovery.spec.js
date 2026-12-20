jest.mock("../dist/config/environment", () => ({
  environment: {
    EVOLUTION_INSTANCE_NAME: "teste",
    EVOLUTION_API_URL: "https://example.invalid",
    EVOLUTION_API_KEY: "teste",
  },
}));

const { AccessService } = require("../dist/services/access.service");
const { WhatsAppSettingsService } = require("../dist/services/whatsapp-settings.service");
const backup = require("../dist/services/whatsapp-backup.service");

afterEach(() => jest.restoreAllMocks());

test.each([["PARTICIPANTE", true], ["COORDENADOR", true], ["PARTICIPANTE", false]])("recuperação de %s por WhatsApp sem PDF, envio confirmado = %s", async (role, confirmed) => {
  const send = jest.spyOn(global, "fetch").mockResolvedValue({
    ok: confirmed, json: async () => ({ key: { id: "teste" } }),
  });
  const archive = jest.spyOn(backup, "backupAttempt").mockResolvedValue();
  const user = {
    findFirst: jest.fn().mockResolvedValue({ role, id: "teste", phone: "21999991111" }),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  await new AccessService({ user }, {}).sendCoordinatorRecovery("teste@example.invalid");
  expect(send).toHaveBeenCalledTimes(1);
  const { text } = JSON.parse(send.mock.calls[0][1].body);
  expect(text).toMatch(/Senha provisória: \S+/);
  expect(text).toContain("15 minutos");
  expect(text).not.toMatch(/pdf|download|código|imprimir/i);
  expect(archive).not.toHaveBeenCalled();
  expect(user.updateMany).toHaveBeenCalledTimes(confirmed ? 2 : 3);
});

test("master não lista nem baixa comprovantes antigos de recuperação", async () => {
  const settings = new WhatsAppSettingsService({});
  const master = { role: "MASTER", sub: "admin" };
  await expect(settings.backups(master, 0)).rejects.toMatchObject({ status: 403 });
  await expect(settings.download(master, "id")).rejects.toMatchObject({ status: 403 });
});

test.each([false, true])("provisória de uso único e troca obrigatória, assistente = %s", async assistant => {
  const bcrypt = require("bcrypt");
  const account = {
    id: "p", active: true, role: "PARTICIPANTE", email: "p@example.invalid",
    passwordHash: await bcrypt.hash("senha-antiga", 4),
    coordinatorRecoveryHash: await bcrypt.hash("provisoria", 4),
    coordinatorRecoveryExpiresAt: new Date(Date.now() + 60000),
  };
  const user = {
    findUnique: async () => ({ ...account }),
    findUniqueOrThrow: async () => ({ ...account }),
    updateMany: async ({ data }) => { Object.assign(account, data); return { count: 1 }; },
  };
  const service = new AccessService({ user, eventAssistant: { findFirst: async () => assistant ? {} : null } },
    { signAsync: async () => "token" });
  const login = password => service.login({ email: account.email, password });
  const result = await login("provisoria");
  expect(result.user.mustChangePassword).toBe(true);
  expect(Boolean(result.user.profileOnly)).toBe(!assistant);
  await expect(login("provisoria")).rejects.toMatchObject({ status: 401 });
  await expect(login("senha-antiga")).rejects.toMatchObject({ status: 401 });
  const version = account.passwordSessionVersion;
  await expect(service.changePassword("p", "provisoria", version)).rejects.toMatchObject({ status: 400 });
  await service.changePassword("p", "nova-senha", version);
  expect((await login("nova-senha")).user.mustChangePassword).toBe(false);
  expect(account.passwordSessionVersion).not.toBe(version);
});
