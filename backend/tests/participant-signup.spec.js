jest.mock("../dist/config/mail.config", () => ({ sendEmail: jest.fn() }));
const { sendEmail } = require("../dist/config/mail.config");
const { ParticipantsService } = require("../dist/services/participants.service");
const { AccessService } = require("../dist/services/access.service");

const actor = { sub: "coord", role: "COORDENADOR" };
const request = { id: "req", name: "Ana", phone: "21999998888", cpf: "52998224725", email: "ana@example.org" };
function database(existing = null) {
  const db = {
    $transaction: fn => fn(db),
    participantRegistrationRequest: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: async () => ({ ...request, participantId: existing?.id }),
      update: jest.fn(),
    },
    user: {
      findUnique: jest.fn().mockResolvedValue(existing),
      create: jest.fn(async ({ data }) => ({ ...data, id: "p1", active: true })),
      update: jest.fn(),
    },
    eventAssistant: { findFirst: async () => null },
    coordinatorParticipant: { upsert: jest.fn() },
    auditLog: { create: jest.fn() },
  };
  return db;
}
beforeEach(() => sendEmail.mockReset().mockResolvedValue(undefined));

test("a aprovação preserva a senha escolhida e o participante entra sem permissões de gestão", async () => {
  const password = "senha-pessoal";
  const email = request.email;
  const db = database();
  db.participantRegistrationRequest.findUniqueOrThrow = async () => ({
    ...request, passwordHash: await require("bcrypt").hash(password, 4),
  });
  const result = await new ParticipantsService(db).approveRegistrationRequest(actor, request.id);
  expect(result).toEqual({ requestId: "req", participantId: "p1", createdAccount: true, credentialsSent: false, needsRecovery: false });
  expect(db.participantRegistrationRequest.updateMany.mock.calls[0][0].where).toEqual({
    id: "req", coordinatorId: "coord", status: "PENDING",
  });
  expect(sendEmail.mock.calls[0][2]).not.toContain(password);
  expect(db.participantRegistrationRequest.update.mock.calls[0][0].data.passwordHash).toBeNull();
  db.user.findUnique.mockResolvedValue(await db.user.create.mock.results[0].value);
  const service = new AccessService(db, { signAsync: async () => "token" });
  const login = await service.login({ email, password });
  expect(login.user).toMatchObject({ profileOnly: true, mustChangePassword: false, role: "PARTICIPANTE" });
  expect(JSON.stringify(result)).not.toContain(password);
});

test("pedido antigo sem senha exige recuperação mesmo com SMTP indisponível", async () => {
  sendEmail.mockRejectedValueOnce(new Error("SMTP indisponível"));
  const db = database();
  const result = await new ParticipantsService(db).approveRegistrationRequest(actor, request.id);
  expect(result.needsRecovery).toBe(true);
  expect(db.user.create.mock.calls[0][0].data.mustChangePassword).toBe(true);
});

test("vincular uma conta existente não altera senha, perfil ou Pix", async () => {
  const db = database({ id: "p1", active: true, role: "PARTICIPANTE", cpf: request.cpf, pixKey: "anterior" });
  const result = await new ParticipantsService(db).approveRegistrationRequest(actor, request.id);
  expect(result.createdAccount).toBe(false);
  expect(db.user.update).not.toHaveBeenCalled();
  expect(db.user.create).not.toHaveBeenCalled();
  expect(sendEmail).not.toHaveBeenCalled();
});

test("uma conta existente só pode ser vinculada com confirmação da senha e sem armazená-la no pedido", async () => {
  const { ParticipantRegistrationService } = require("../dist/services/participant-registration.service");
  const bcrypt = require("bcrypt");
  const db = database({ id: "p1", active: true, role: "PARTICIPANTE", cpf: request.cpf,
    passwordHash: await bcrypt.hash("exemplo-teste", 4) });
  db.user.findFirst = async () => ({ id: "coord", email: "c@example.org", name: "Coordenação" });
  db.coordinatorParticipant.findUnique = async () => null;
  db.participantRegistrationRequest.findFirst = async () => null;
  db.participantRegistrationRequest.create = jest.fn().mockResolvedValue({ id: "req" });
  const service = new ParticipantRegistrationService(db);
  const data = { ...request, coordinator: "coord", password: "senha-errada" };
  await expect(service.submit(data)).rejects.toMatchObject({ status: 409 });
  expect(db.participantRegistrationRequest.create).not.toHaveBeenCalled();
  await service.submit({ ...data, password: "exemplo-teste" });
  const saved = db.participantRegistrationRequest.create.mock.calls[0][0].data;
  expect(saved.participantId).toBe("p1");
  expect(saved.passwordHash).toBeNull();
  expect(saved).not.toHaveProperty("password");
});
