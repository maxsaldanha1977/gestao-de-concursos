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

test.each([true, false])("recuperação por WhatsApp sem PDF, envio confirmado = %s", async confirmed => {
  const send = jest.spyOn(global, "fetch").mockResolvedValue({
    ok: confirmed, json: async () => ({ key: { id: "teste" } }),
  });
  const archive = jest.spyOn(backup, "backupAttempt").mockResolvedValue();
  const user = {
    findFirst: jest.fn().mockResolvedValue({ id: "teste", phone: "21999991111" }),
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
