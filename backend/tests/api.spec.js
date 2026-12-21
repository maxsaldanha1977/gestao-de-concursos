require("reflect-metadata");
process.env.JWT_SECRET = require("node:crypto").randomBytes(40).toString("hex");
const { RequestMethod, Logger } = require("@nestjs/common");
const { JwtService } = require("@nestjs/jwt");
const { AppModule, createApp } = require("../dist/app");
const { Db } = require("../dist/repositories/database.repository");
const { EventRsvpService } = require("../dist/services/event-rsvp.service");
const routes = require("./routes.json");

let app, origin, db;

beforeAll(async () => {
  Logger.overrideLogger(false);
  for (const provider of [Db, EventRsvpService]) {
    jest.spyOn(provider.prototype, "onModuleInit").mockImplementation(() => undefined);
  }
  app = await createApp();
  db = app.get(Db);
  jest.spyOn(db.auditLog, "create").mockResolvedValue({});
  jest.spyOn(db.user, "findUnique").mockResolvedValue({
    active: true,
    vipAccess: true,
    role: "COORDENADOR",
    mustChangePassword: false,
  });
  jest.spyOn(db.event, "findMany").mockResolvedValue([{ organizer: "Fundação Regional" }]);
  await app.listen(0, "127.0.0.1");
  origin = await app.getUrl();
});

beforeEach(() => jest.clearAllMocks());

afterAll(async () => {
  if (app) await app.close();
  jest.restoreAllMocks();
});

test("preserva os métodos, caminhos, guards, permissões da banca e status HTTP explícitos", () => {
  const get = (object, key) => Reflect.getMetadata(key, object);
  const actual = get(AppModule, "controllers").flatMap((controller) =>
    Object.values(Object.getOwnPropertyDescriptors(controller.prototype))
      .map((property) => property.value)
      .filter((method) => typeof method === "function" && get(method, "method") !== undefined)
      .map((method) => [
        RequestMethod[get(method, "method")],
        [get(controller, "path"), get(method, "path")]
          .filter((path) => path && path !== "/")
          .join("/"),
        [...(get(controller, "__guards__") || []), ...(get(method, "__guards__") || [])]
          .map((guard) => guard.name)
          .join(","),
        get(method, "boardAccess") || false,
        get(method, "__httpCode__") || null,
      ]),
  );
  expect(actual).toEqual(routes);
});

test("a raiz responde ao healthcheck", async () => {
  const response = await fetch(origin);
  expect(response.status).toBe(200);
  expect(await response.text()).toContain("Gestão de Concursos");
});

test("o pipe global recusa dados inválidos antes da consulta de login", async () => {
  const result = await fetch(origin + "/api/v1/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  expect(result.status).toBe(400);
  expect(db.user.findUnique).not.toHaveBeenCalled();
});

test("uma consulta privada exige sessão", async () => {
  const response = await fetch(origin + "/api/v1/events/organizers");
  expect(response.status).toBe(401);
  expect(db.event.findMany).not.toHaveBeenCalled();
});

test("SO-ORG-03: restringe as sugestões ao coordenador autenticado", async () => {
  const token = app.get(JwtService).sign({ sub: "coord-1", role: "COORDENADOR" });
  const response = await fetch(origin + "/api/v1/events/organizers", {
    headers: { Authorization: "Bearer " + token },
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toContain("Fundação Regional");
  expect(db.event.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { coordinatorId: "coord-1", organizer: { not: null } },
    }),
  );
});

test("valida as etapas e adiciona o roteiro ao evento autorizado", async () => {
  const token = app.get(JwtService).sign({ sub: "coord-1", role: "COORDENADOR" });
  const scoped = jest.spyOn(db.event, "findFirst").mockResolvedValue({ id: "evt" });
  const create = jest.spyOn(db.coordinationStep, "createMany").mockResolvedValue({ count: 1 });
  const send = steps => fetch(origin + "/api/v1/events/evt/coordination-steps", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ steps }),
  });
  expect((await send([])).status).toBe(400);
  expect((await send([{ key: "x:y", description: " " }])).status).toBe(400);
  expect(create).not.toHaveBeenCalled();
  const response = await send([{ key: "d2026-11-29-am-open-0", description: "Conferir ata" }]);
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({ count: 1 });
  expect(scoped).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: "evt" }) }));
  expect(create).toHaveBeenCalledTimes(1);
});

test("edição e exclusão de passos ficam no evento autorizado e não alteram materiais", async () => {
  const token = app.get(JwtService).sign({ sub: "coord-1", role: "COORDENADOR" });
  jest.spyOn(db.event, "findFirst").mockResolvedValue({ id: "evt" });
  const edit = jest.spyOn(db.coordinationStep, "updateMany").mockResolvedValue({ count: 1 });
  const remove = jest.spyOn(db.coordinationStep, "deleteMany").mockResolvedValue({ count: 0 });
  const headers = { Authorization: "Bearer " + token, "Content-Type": "application/json" };
  const url = origin + "/api/v1/events/evt/coordination-steps/step";
  const response = await fetch(url, {
    method: "PUT", headers, body: JSON.stringify({ description: "Abrir salas", quantity: 12 }),
  });
  expect(response.status).toBe(200);
  expect(edit).toHaveBeenCalledWith({ where: { eventId: "evt", id: "step" }, data: { description: "Abrir salas" } });
  expect((await fetch(url, { method: "DELETE", headers })).status).toBe(404);
  expect(remove).toHaveBeenCalledWith({ where: { eventId: "evt", id: "step" } });
  const material = await fetch(origin + "/api/v1/events/evt/checklist", {
    method: "POST", headers, body: JSON.stringify({ description: "Canetas" }),
  });
  expect(material.status).toBe(400);
});

test("etapas aceitam edição e exclusão somente no evento e prefixo confirmados", async () => {
  const token = app.get(JwtService).sign({ sub: "coord-1", role: "COORDENADOR" });
  jest.spyOn(db.event, "findFirst").mockResolvedValue({ id: "evt" });
  const save = jest.spyOn(db.coordinationPhase, "upsert").mockResolvedValue({ id: "phase" });
  const tx = {
    coordinationStep: { deleteMany: jest.fn().mockResolvedValue({ count: 2 }) },
    coordinationPhase: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
  };
  jest.spyOn(db, "$transaction").mockImplementation(async fn => fn(tx));
  const headers = { Authorization: "Bearer " + token, "Content-Type": "application/json" };
  const base = origin + "/api/v1/events/evt/coordination-phases/";
  const prefix = "d2026-11-29-am-entry-";
  const body = JSON.stringify({ title: "Recepção", time: "06:00", group: "Manhã", position: 10 });
  expect((await fetch(base + "d0-am-", { method: "PUT", headers, body })).status).toBe(400);
  expect((await fetch(base + prefix, { method: "PUT", headers, body })).status).toBe(200);
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ where: { eventId_prefix: { eventId: "evt", prefix } } }));
  const remove = count => fetch(base + prefix + "?steps=" + count, { method: "DELETE", headers });
  expect((await remove(1)).status).toBe(409);
  expect((await remove(2)).status).toBe(200);
  expect(tx.coordinationStep.deleteMany).toHaveBeenCalledWith({ where: { eventId: "evt", key: { startsWith: prefix } } });
});

test("ações precisam de vínculo válido e não aceitam destinos arbitrários", async () => {
  const token = app.get(JwtService).sign({ sub: "coord-1", role: "COORDENADOR" });
  jest.spyOn(db.event, "findFirst").mockResolvedValue({ id: "evt" });
  const edit = jest.spyOn(db.coordinationStep, "updateMany").mockResolvedValue({ count: 1 });
  const send = action => fetch(origin + "/api/v1/events/evt/coordination-steps/step", {
    method: "PUT", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ description: "Contagem", action, automatic: true, showResult: true }),
  });
  expect((await send("none")).status).toBe(400);
  expect((await send("inexistente")).status).toBe(400);
  expect((await send("counts")).status).toBe(200);
  expect(edit).toHaveBeenCalledWith({ where: { eventId: "evt", id: "step" },
    data: { description: "Contagem", action: "counts", automatic: true, showResult: true } });
});

test("a leitura dos eventos mantém atalhos antigos e recalcula os passos automáticos", async () => {
  const token = app.get(JwtService).sign({ sub: "coord-1", role: "COORDENADOR" });
  db.event.findMany.mockResolvedValueOnce([{
    id: "evt", coordinatorId: "coord-1", assistants: [], participations: [], venues: [],
    mailbags: [{ checks: [{ stage: "ABERTURA" }] }], checklist: [{ checked: true }],
    coordinationSteps: [
      { key: "d2026-11-29-am-start-1", action: null, automatic: false, checked: false },
      { key: "d2026-11-29-am-open-0", action: null, automatic: false, checked: false },
      { key: "d2026-11-29-am-start-0", action: "checklist", automatic: true, showResult: true, checked: false },
    ],
  }]);
  const response = await fetch(origin + "/api/v1/events", { headers: { Authorization: "Bearer " + token } });
  expect(response.status).toBe(200);
  const [event] = await response.json();
  expect(event.coordinationSteps[0]).toMatchObject({ action: "counts", checked: false, showResult: true });
  expect(event.coordinationSteps[1]).toMatchObject({ action: "mailbags", checked: false });
  expect(event.coordinationSteps[2]).toMatchObject({ action: "checklist", checked: true, result: "1 de 1 materiais conferidos." });
  expect(event.mailbags).toBeUndefined();
});

test("cadastro recusa senha curta e a fila de aprovação exige sessão master", async () => {
  const path = origin + "/api/v1/";
  const response = await fetch(path + "auth/coordinator-registrations", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Teste", email: "teste@example.org", phone: "21999998888", password: "curta" }),
  });
  expect(response.status).toBe(400);
  const pending = path + "master/coordinator-registrations";
  expect((await fetch(pending)).status).toBe(401);
  const token = app.get(JwtService).sign({ sub: "coord-1", role: "COORDENADOR" });
  expect((await fetch(pending, { headers: { Authorization: "Bearer " + token } })).status).toBe(403);
});

test("coordenador confirma a senha atual e recebe uma sessão renovada ao alterar a senha", async () => {
  const bcrypt = require("bcrypt");
  const jwt = app.get(JwtService);
  const user = {
    id: "coord-1", role: "COORDENADOR", mustChangePassword: false,
    passwordHash: await bcrypt.hash("senha-antiga", 4),
  };
  const read = jest.spyOn(db.user, "findUniqueOrThrow").mockResolvedValue(user);
  const update = jest.spyOn(db.user, "updateMany").mockImplementation(async ({ data }) => {
    Object.assign(user, data);
    return { count: 1 };
  });
  const token = jwt.sign({ sub: user.id, role: user.role });
  const change = (currentPassword, password = "senha-nova") => fetch(origin + "/api/v1/auth/change-password", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ currentPassword, password }),
  });
  try {
    expect((await change()).status).toBe(400);
    expect((await change("incorreta")).status).toBe(400);
    expect((await change("senha-antiga", "senha-antiga")).status).toBe(400);
    expect((await change("senha-antiga", "curta")).status).toBe(400);
    expect(update).not.toHaveBeenCalled();
    const result = await change("senha-antiga");
    expect(result.status).toBe(201);
    expect(update.mock.calls[0][0].where).toMatchObject({ id: user.id, mustChangePassword: false });
    expect(await bcrypt.compare("senha-nova", user.passwordHash)).toBe(true);
    expect(user.coordinatorRecoveryHash).toBeNull();
    expect(user.passwordSessionVersion).toBeTruthy();
    expect(jwt.verify((await result.json()).accessToken).passwordSessionVersion).toBe(user.passwordSessionVersion);
  } finally {
    read.mockRestore();
    update.mockRestore();
  }
});

test("o coordenador define o uso de malotes separadamente por evento", async () => {
  const token = app.get(JwtService).sign({ sub: "coord-1", role: "COORDENADOR" });
  const send = (path, method, mailbagsEnabled) => fetch(origin + "/api/v1/events" + path, {
    method, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Prova", mailbagsEnabled }),
  });
  const jobs = jest.spyOn(db.coordinatorFunction, "findMany").mockResolvedValue([{ active: false }]);
  const create = jest.spyOn(db.event, "create").mockImplementation(async ({ data }) => data);
  const find = jest.spyOn(db.event, "findFirst").mockResolvedValue({ id: "B" });
  const update = jest.spyOn(db.event, "update").mockImplementation(async ({ data }) => data);
  try {
    const created = await send("", "POST", false);
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({ mailbagsEnabled: false });
    expect((await send("/B", "PUT", "false")).status).toBe(400);
    expect(update).not.toHaveBeenCalled();
    expect((await send("/B", "PUT", true)).status).toBe(200);
    expect(update).toHaveBeenCalledWith({
      where: { id: "B" }, data: expect.objectContaining({ mailbagsEnabled: true }),
    });
  } finally {
    for (const spy of [jobs, create, find, update]) spy.mockRestore();
  }
});

test("participante sem função de assistente pode editar apenas o próprio perfil e Pix", async () => {
  const token = app.get(JwtService).sign({ sub: "p1", role: "PARTICIPANTE" });
  const headers = { Authorization: "Bearer " + token, "Content-Type": "application/json" };
  const account = jest.spyOn(db.user, "findUniqueOrThrow").mockResolvedValue({ phone: "5521999999999" });
  const assistant = jest.spyOn(db.eventAssistant, "findFirst").mockResolvedValue(null);
  const update = jest.spyOn(db.user, "update").mockResolvedValue({ name: "Ana", pixKey: "ana@example.org" });
  db.user.findUnique.mockResolvedValue({ active: true, role: "PARTICIPANTE", mustChangePassword: false });
  try {
    const request = (body) => fetch(origin + "/api/v1/users/me", {
      method: "PATCH", headers, body: JSON.stringify(body),
    });
    expect((await request({ name: "Ana", pixKeyType: "EMAIL", pixKey: "invalida" })).status).toBe(400);
    expect(update).not.toHaveBeenCalled();
    const result = await request({ id: "outro", name: "Ana", phone: "21999998888", pixKeyType: "EMAIL", pixKey: "ana@example.org" });
    expect(result.status).toBe(200);
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "p1" }, data: expect.objectContaining({ coordinatorRecoveryHash: null, coordinatorRecoveryExpiresAt: null, pixKey: "ana@example.org", phone: "5521999998888" }),
    }));
    expect((await fetch(origin + "/api/v1/events", { headers })).status).toBe(403);
  } finally {
    account.mockRestore();
    assistant.mockRestore();
    update.mockRestore();
    db.user.findUnique.mockResolvedValue({ active: true, role: "COORDENADOR", vipAccess: true });
  }
});

test("cadastro pelo login gera apenas um pedido pendente para o coordenador indicado", async () => {
  const mail = jest.spyOn(require("../dist/config/mail.config"), "sendEmail").mockResolvedValue();
  const coordinator = jest.spyOn(db.user, "findFirst").mockResolvedValue({ id: "c1", name: "Coordenação", email: "c@example.org" });
  const pending = jest.spyOn(db.participantRegistrationRequest, "findFirst").mockResolvedValueOnce(null).mockResolvedValue({ id: "p1" });
  const create = jest.spyOn(db.participantRegistrationRequest, "create").mockResolvedValue({ id: "p1", status: "PENDING" });
  db.user.findUnique.mockResolvedValue(null);
  try {
    const submit = (coordinator, cpf) => fetch(origin + "/api/v1/auth/participant-registrations", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ coordinator, password: "minha-senha", name: "Ana", cpf, phone: "21999998888", email: "ana@example.org", status: "APPROVED" }),
    });
    expect((await submit("c@example.org", "00000000000")).status).toBe(400);
    expect((await submit("c@example.org", "52998224725")).status).toBe(202);
    expect((await submit("c1", "52998224725")).status).toBe(202);
    expect(coordinator.mock.calls[1][0].where).toEqual({ email: "c@example.org", role: "COORDENADOR", active: true });
    expect(coordinator.mock.calls[2][0].where.id).toBe("c1");
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][0].data).toEqual({
      passwordHash: expect.any(String), coordinatorId: "c1", name: "Ana", cpf: "52998224725", phone: "5521999998888", email: "ana@example.org",
    });
    expect(await require("bcrypt").compare("minha-senha", create.mock.calls[0][0].data.passwordHash)).toBe(true);
    expect(mail).toHaveBeenCalledTimes(1);
  } finally {
    for (const spy of [coordinator, pending, create, mail]) spy.mockRestore();
    db.user.findUnique.mockResolvedValue({ active: true, role: "COORDENADOR", vipAccess: true });
  }
});

test("sessão com senha provisória exige troca antes de acessar o perfil", async () => {
  const token = app.get(JwtService).sign({ sub: "p1", role: "PARTICIPANTE" });
  const headers = { Authorization: "Bearer " + token };
  db.user.findUnique.mockResolvedValue({ active: true, role: "PARTICIPANTE", mustChangePassword: true });
  try {
    for (const suffix of ["", "?next=/auth/change-password"]) {
      const result = await fetch(origin + "/api/v1/users/me" + suffix, { headers });
      expect(result.status).toBe(403);
    }
  } finally {
    db.user.findUnique.mockResolvedValue({ active: true, role: "COORDENADOR", vipAccess: true });
  }
});

test("termo de LGPD retorna apenas nome e e-mail da coordenação ativa indicada", async () => {
  const lookup = jest.spyOn(db.user, "findFirst").mockResolvedValue({
    id: "c1", email: "coord@example.org", name: "Ana", phone: "privado",
  });
  const contact = coordinator => fetch(origin + "/api/v1/auth/coordinator-contact", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ coordinator }),
  });
  try {
    for (const reference of ["c1", "Coord@example.org"]) {
      const result = await contact(reference);
      expect(result.status).toBe(200);
      expect(await result.json()).toEqual({ name: "Ana", email: "coord@example.org" });
      expect(lookup).toHaveBeenLastCalledWith(expect.objectContaining({ where: {
        role: "COORDENADOR", active: true, ...(reference === "c1" ? { id: "c1" } : { email: "coord@example.org" }),
      } }));
    }
    lookup.mockResolvedValue(null);
    expect((await contact("inativo")).status).toBe(404);
  } finally {
    lookup.mockRestore();
  }
});

test("avisos de presença chegam à Visão Geral após a gravação de falta e de presença", async () => {
  const { AttendanceChangesService } = require("../dist/services/attendance-changes.service");
  const changes = app.get(AttendanceChangesService);
  const original = changes.wait.bind(changes);
  const listen = jest.spyOn(changes, "wait");
  const scoped = jest.spyOn(db.event, "findFirst").mockResolvedValue({ coordinatorId: "coord-1" });
  const update = jest.spyOn(db.participation, "update").mockImplementation(async ({ data }) => ({
    id: "p", eventId: "evt", userId: "member", attendance: data.attendance,
  }));
  const transaction = jest.spyOn(db, "$transaction").mockImplementation(fn => fn({
    participation: { update },
    assignment: { deleteMany: jest.fn() },
    eventAssistantFloor: { deleteMany: jest.fn() },
    eventAssistant: { updateMany: jest.fn(), findMany: async () => [] },
  }));
  const token = app.get(JwtService).sign({ sub: "coord-1", role: "COORDENADOR" });
  const headers = { Authorization: "Bearer " + token, "Content-Type": "application/json" };
  try {
    for (const attendance of ["FALTOU", "PRESENTE"]) {
      const ready = new Promise(resolve => listen.mockImplementationOnce(id => {
        resolve(id);
        return original(id);
      }));
      const notification = fetch(origin + "/api/v1/dashboard/attendance-changes", {
        headers, signal: AbortSignal.timeout(4000),
      });
      expect(await ready).toBe("coord-1");
      const saved = await fetch(origin + "/api/v1/events/evt/presence", {
        headers, method: "POST", body: JSON.stringify({ attendance, userId: "member" }),
      });
      expect(saved.ok).toBe(true);
      expect(await (await notification).json()).toEqual({ changed: true });
    }
  } finally {
    transaction.mockRestore();
    listen.mockRestore();
    scoped.mockRestore();
    update.mockRestore();
  }
});
