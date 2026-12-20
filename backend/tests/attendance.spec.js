const { EventsService } = require("../dist/services/events.service");
const actor = { role: "COORDENADOR", sub: "coord" };
const update = jest.fn(({ data }) => data);
const scoped = jest.fn();
const service = new EventsService({ participation: { update } }, { scoped });
const change = attendance => service.presence(actor, "event", { attendance, userId: "user" });

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date("2026-12-21T02:59:59Z"));
  update.mockClear();
  scoped.mockResolvedValue({ date: new Date("2026-12-20") });
});
afterEach(() => jest.useRealTimers());

test.each(["NAO_REGISTRADO", "", null])("rejeita status %p", async status => {
  await expect(change(status)).rejects.toThrow("Status inválido");
  expect(update).not.toHaveBeenCalled();
});
test.each([null, "2026-12-19", "2026-12-21"])("bloqueia falta fora da prova %p", async date => {
  scoped.mockResolvedValue({ date: date && new Date(date) });
  await expect(change("FALTOU")).rejects.toThrow("dia do evento");
  expect(update).not.toHaveBeenCalled();
  await expect(change("PRESENTE")).resolves.toMatchObject({ attendance: "PRESENTE" });
});
test("permite ausência no dia local da prova e nos dias adicionais", async () => {
  await expect(change("FALTOU")).resolves.toMatchObject({ attendance: "FALTOU" });
  scoped.mockResolvedValue({ date: new Date("2026-12-13"), scheduleDetails: { additionalDays: [{ date: "2026-12-20" }] } });
  await expect(change("FALTOU")).resolves.toMatchObject({ attendanceUpdatedBy: "coord" });
});
