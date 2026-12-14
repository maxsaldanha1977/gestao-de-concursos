const { MasterService } = require("../dist/services/master.service");
const { Prisma } = require("@prisma/client");

const actor = { sub: "master", role: "MASTER" };
const account = { id: "board", name: "Ana Silva", email: "ana@example.org", phone: "5521999999999" };
const where = { id: account.id, role: "RESPONSAVEL_BANCA" };
let db, service;

beforeEach(() => {
  db = {
    $transaction: jest.fn(fn => fn(db)),
    user: {
      findUnique: jest.fn().mockResolvedValue(account),
      update: jest.fn().mockResolvedValue(account),
      delete: jest.fn().mockResolvedValue({ id: account.id }),
    },
    auditLog: { create: jest.fn() },
  };
  service = new MasterService(db);
});

test("edita somente a conta da banca e mantém a sessão para o mesmo contato", async () => {
  await service.updateBoardMember(actor, account.id, {
    name: " Ana Lima ", email: "ANA@example.org", phone: "(21) 99999-9999",
  });
  expect(db.user.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where }));
  expect(db.user.update).toHaveBeenCalledWith(expect.objectContaining({
    where, data: { name: "Ana Lima", email: account.email, phone: account.phone },
  }));
  expect(db.auditLog.create).toHaveBeenCalledTimes(1);
});

test("alterar contato invalida a sessão e a recuperação anterior", async () => {
  await service.updateBoardMember(actor, account.id, { ...account, email: "novo@example.org" });
  expect(db.user.update.mock.calls[0][0].data).toMatchObject({
    coordinatorRecoveryHash: null, coordinatorRecoveryExpiresAt: null,
    passwordSessionVersion: expect.any(String),
  });
});

test("a exclusão restringe o perfil e registra a auditoria", async () => {
  await expect(service.deleteBoardMember(actor, account.id)).resolves.toEqual({ id: account.id });
  expect(db.user.delete).toHaveBeenCalledWith({ where, select: { id: true } });
  expect(db.auditLog.create).toHaveBeenCalledTimes(1);
});

test.each(["updateBoardMember", "deleteBoardMember"])("%s exige master", async method => {
  await expect(service[method]({ role: "COORDENADOR" }, account.id, account)).rejects.toMatchObject({ status: 403 });
  expect(db.$transaction).not.toHaveBeenCalled();
});

test("rejeita contato inválido, e-mail duplicado e alvo de outro perfil", async () => {
  const failure = code => new Prisma.PrismaClientKnownRequestError("erro", { code, clientVersion: "test" });
  await expect(service.updateBoardMember(actor, account.id, { ...account, phone: "12" })).rejects.toMatchObject({ status: 400 });
  db.user.update.mockRejectedValueOnce(failure("P2002"));
  await expect(service.updateBoardMember(actor, account.id, account)).rejects.toMatchObject({ status: 409 });
  db.user.findUnique.mockResolvedValueOnce(null);
  await expect(service.updateBoardMember(actor, "other", account)).rejects.toMatchObject({ status: 404 });
  db.user.delete.mockRejectedValueOnce(failure("P2025"));
  await expect(service.deleteBoardMember(actor, "other")).rejects.toMatchObject({ status: 404 });
  expect(db.auditLog.create).not.toHaveBeenCalled();
});
