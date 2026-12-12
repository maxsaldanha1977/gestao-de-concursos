require("reflect-metadata");
process.env.JWT_SECRET = require("node:crypto").randomBytes(40).toString("hex");
const { RequestMethod, Logger } = require("@nestjs/common");
const { JwtService } = require("@nestjs/jwt");
const { AppModule, createApp } = require("../dist/app");
const { Db } = require("../dist/repositories/database.repository");
const { GoogleFormsSyncService } = require("../dist/services/google-forms-sync.service");
const { EventRsvpService } = require("../dist/services/event-rsvp.service");
const routes = require("./routes.json");

let app, origin, db;

beforeAll(async () => {
  Logger.overrideLogger(false);
  for (const provider of [Db, GoogleFormsSyncService, EventRsvpService]) {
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
