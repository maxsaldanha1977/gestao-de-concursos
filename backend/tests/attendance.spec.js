const { EventsService } = require("../dist/services/events.service");
const actor = { role: "COORDENADOR", sub: "coord" };
const update = jest.fn(({ data }) => ({ ...data, id: "p", eventId: "event", userId: "user" }));
const scoped = jest.fn();
const tx = {
  participation: { update },
  assignment: { deleteMany: jest.fn() },
  eventAssistantFloor: { deleteMany: jest.fn() },
  eventAssistant: { updateMany: jest.fn(), findMany: async () => [] },
};
const service = new EventsService({ $transaction: fn => fn(tx) }, { scoped });
const change = attendance => service.presence(actor, "event", { attendance, userId: "user" });

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date("2026-12-21T02:59:59Z"));
  jest.clearAllMocks();
  scoped.mockResolvedValue({ date: new Date("2026-12-20") });
});
afterEach(() => jest.useRealTimers());

test.each(["NAO_REGISTRADO", "", null])("rejeita status %p", async status => {
  await expect(change(status)).rejects.toThrow("Status inválido");
  expect(update).not.toHaveBeenCalled();
});
test.each([null, "2026-12-19", "2026-12-20", "2026-12-21"])("permite marcar e corrigir falta com data %p", async date => {
  scoped.mockResolvedValue({ date: date && new Date(date) });
  await expect(change("FALTOU")).resolves.toMatchObject({ attendance: "FALTOU", attendanceUpdatedBy: "coord" });
  await expect(change("PRESENTE")).resolves.toMatchObject({ attendance: "PRESENTE" });
  expect(tx.assignment.deleteMany).toHaveBeenCalledTimes(1);
  expect(tx.assignment.deleteMany).toHaveBeenCalledWith({ where: { participationId: "p" } });
});

test("somente a coordenação e o participante afetado recebem o aviso", () => {
  const { AttendanceChangesService } = require("../dist/services/attendance-changes.service");
  const changes = new AttendanceChangesService();
  const notified = [];
  const listeners = ["coord", "user", "outro"].map(id =>
    changes.wait(id).subscribe(() => notified.push(id)));
  changes.publish("coord", "user");
  expect(notified).toEqual(["coord", "user"]);
  listeners.forEach(listener => listener.unsubscribe());
});
