const { ParticipantsService } = require("../dist/services/participants.service");

const actor = { role: "COORDENADOR", sub: "coord" };

test.each([
  [[], false, false],
  [["NAO_REGISTRADO"], true, true],
  [["FALTOU"], true, false],
  [["NAO_REGISTRADO", "PRESENTE"], true, true],
])("histórico da coordenação com presenças %j", async (statuses, linked, worked) => {
  const participations = statuses.map(attendance => ({ attendance, event: { date: new Date("2020-01-01") } }));
  const findMany = jest.fn().mockResolvedValue([{ participant: { participations } }]);
  const service = new ParticipantsService({ coordinatorParticipant: { findMany } });
  const [person] = await service.list(actor);
  expect(findMany.mock.calls[0][0].include.participant.select.participations.where)
    .toEqual({ event: { coordinatorId: actor.sub } });
  expect(person.hasEventWithCoordinator).toBe(linked);
  expect(person.workedWithCoordinator).toBe(worked);
});

test("catálogo separa vínculos locais das presenças em outras coordenações", async () => {
  const findMany = jest.fn().mockResolvedValue([0, 1].map(count => ({
    _count: { participations: count },
    participations: [{ event: { coordinatorId: "outro", name: "Concurso" } }],
  })));
  const people = await new ParticipantsService({ user: { findMany } }).directory(actor);
  const { select } = findMany.mock.calls[0][0];
  expect(select._count.select.participations.where).toEqual({ event: { coordinatorId: actor.sub } });
  expect(select.participations.where).toEqual({ attendance: { not: "FALTOU" }, event: { date: { lte: expect.any(Date) } } });
  expect(people.map(person => person.hasEventWithCoordinator)).toEqual([false, true]);
  for (const person of people) {
    expect(person.workedWithCoordinator).toBe(false);
    expect(person.contests).toEqual([{ name: "Concurso" }]);
    expect(person).not.toHaveProperty("_count");
  }
});

test("participações futuras ou sem data não contam como trabalho realizado", async () => {
  const participations = [null, new Date("2099-01-01")].map(date => ({ attendance: "PRESENTE", event: { date } }));
  const findMany = jest.fn().mockResolvedValue([{ participant: { participations } }]);
  const [person] = await new ParticipantsService({ coordinatorParticipant: { findMany } }).list(actor);
  expect(person.workedWithCoordinator).toBe(false);
});
